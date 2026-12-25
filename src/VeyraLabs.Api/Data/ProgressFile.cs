using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Preferences;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Data;

public sealed record SavedHint(int Level, DateTimeOffset RequestedAt);

public sealed record SavedAttempt(string Id, string ExerciseId, int ExerciseVersion, int Seed, bool OnVm, string Status,
    DateTimeOffset StartedAt, DateTimeOffset EndedAt, string Hypothesis, string Explanation, int Hints, int? Score, bool Resolved,
    int Xp, Debrief? Result, SavedHint[] HintTimes, AttemptEvent[] Events, Review? Review);

/// <summary>
/// Finished work, as one file to back up or move to another computer. <c>Places</c> is what the browser kept for the 3D
/// places, and <c>Settings</c> their settings. It holds no other settings, keys, API keys, VMs or anything you made in
/// Create. Version 1 files have neither.
/// </summary>
public sealed record Progress(string Format, int Version, DateTimeOffset Exported, SavedAttempt[] Attempts,
    QuestionAnswer[] Questions, LessonRun[] Lessons, Dictionary<string, string>? Places = null,
    Dictionary<string, JsonElement>? Settings = null);

/// <summary><c>Places</c> is handed back for the browser to keep; <c>Settings</c> counts the ones taken from the file.</summary>
public sealed record ImportResult(int Attempts, int Questions, int Lessons, int AlreadyHere, int Unknown,
    Dictionary<string, string>? Places = null, int Settings = 0);

/// <summary>Strict: a property that is not expected, is missing, repeated or null where it may not be refuses the file.</summary>
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, WriteIndented = false,
    UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow, RespectNullableAnnotations = true,
    RespectRequiredConstructorParameters = true, AllowDuplicateProperties = false)]
[JsonSerializable(typeof(Progress))]
[JsonSerializable(typeof(ImportResult))]
[JsonSerializable(typeof(Dictionary<string, string>))]
public sealed partial class ProgressJson : JsonSerializerContext;

/// <summary>
/// Writes and reads <see cref="Progress"/>. Reading only ever adds: nothing already here is changed or removed, and the
/// whole file is checked before anything is written.
/// </summary>
public sealed partial class ProgressTransfer(Store store, ExerciseLibrary library)
{
    public const string Format = "veyralabs-progress";
    public const int MaxBytes = 20 * 1024 * 1024;
    private const int MaxText = 20_000;

    private readonly SemaphoreSlim _gate = new(1, 1);

    [GeneratedRegex("^[0-9a-f]{32}$")]
    private static partial Regex AttemptId();

    [GeneratedRegex(@"^[A-Za-z0-9._:-]{1,120}$")]
    private static partial Regex Name();

    [GeneratedRegex(@"^veyralabs\.[A-Za-z0-9._:-]{1,160}$")]
    private static partial Regex StoredKey();

    /// <summary>The settings groups that belong to the 3D places.</summary>
    private static readonly string[] PlaceSettings = ["3D places and office", "Operations room"];

    public byte[] Export(Dictionary<string, string>? places = null) =>
        JsonSerializer.SerializeToUtf8Bytes(Snapshot(places), ProgressJson.Default.Progress);

    private Progress Snapshot(Dictionary<string, string>? places) => new(Format, 2, DateTimeOffset.UtcNow,
        [.. store.Attempts().Where(a => a.Status is "completed" or "walked" or "abandoned" && a.EndedAt is not null).Select(a => new SavedAttempt(
            a.Id, a.ExerciseId, a.ExerciseVersion, a.Seed, a.LabId is not null, a.Status, a.StartedAt, a.EndedAt!.Value, a.Hypothesis,
            a.Explanation, a.Hints, a.Score, a.Resolved, a.Xp,
            a.ResultJson.Length == 0 ? null : JsonSerializer.Deserialize(a.ResultJson, AppJson.Default.Debrief),
            [.. store.Hints(a.Id).Select(h => new SavedHint(h.Level, h.RequestedAt))], store.Events(a.Id), store.FindReview(a.Id)))],
        [.. store.QuestionAnswers()], [.. store.LessonRuns()], places ?? [], ChangedPlaceSettings());

    private JsonObject SavedSettings() => JsonNode.Parse(store.Preferences()) as JsonObject ?? [];

    private static JsonElement Element(JsonNode node)
    {
        using var document = JsonDocument.Parse(node.ToJsonString());
        return document.RootElement.Clone();
    }

    private Dictionary<string, JsonElement> ChangedPlaceSettings()
    {
        var saved = SavedSettings();
        return SettingsRegistry.All
            .Where(s => PlaceSettings.Contains(s.Group) && saved[s.Id] is { } node && !SettingsRegistry.Same(Element(node), s.Default))
            .ToDictionary(s => s.Id, s => Element(saved[s.Id]!));
    }

    // Only a setting still at its default is taken from the file, so nothing chosen here is changed.
    private int AddSettings(Dictionary<string, JsonElement> from)
    {
        var saved = SavedSettings();
        var added = 0;
        foreach (var (id, value) in from)
        {
            if (SettingsRegistry.Find(id) is not { } setting || !PlaceSettings.Contains(setting.Group)) continue;
            if (saved[id] is { } node && !SettingsRegistry.Same(Element(node), setting.Default)) continue;
            JsonElement checkedValue;
            try { checkedValue = setting.Check(value); }
            catch (LabException) { continue; }
            if (SettingsRegistry.Same(checkedValue, setting.Default)) continue;
            saved[id] = JsonNode.Parse(checkedValue.GetRawText());
            added++;
        }
        if (added > 0) store.SavePreferences(saved.ToJsonString());
        return added;
    }

    public async Task<ImportResult> ImportAsync(Stream body, CancellationToken cancel)
    {
        using var held = new MemoryStream();
        var buffer = new byte[81920];
        int read;
        while ((read = await body.ReadAsync(buffer, cancel)) > 0)
        {
            if (held.Length + read > MaxBytes) throw new LabException($"That file is over {MaxBytes / 1024 / 1024} MB, which is more than a progress file can be.", 413);
            held.Write(buffer, 0, read);
        }
        var file = Parse(held.ToArray());
        await _gate.WaitAsync(cancel);
        // All of it or none: a second import skips attempts already here, so half of one would stay half.
        try { return store.Atomically(() => Add(file)); }
        finally { _gate.Release(); }
    }

    public static Progress Parse(byte[] bytes)
    {
        Progress? file;
        try { file = JsonSerializer.Deserialize(bytes, ProgressJson.Default.Progress); }
        catch (JsonException e)
        {
            throw new LabException($"That is not a Veyra Labs progress file, or it has been changed or cut short (near line {e.LineNumber + 1}). Export it again and import that file.");
        }
        if (file is null || file.Format != Format) throw new LabException("That is not a Veyra Labs progress file. Choose a file made with Export progress.");
        if (file.Version is not (1 or 2)) throw new LabException($"That file is version {file.Version}, which this Veyra Labs cannot read. Update Veyra Labs, then import it.");
        Validate(file);
        return file;
    }

    private static void Validate(Progress file)
    {
        static void Require(bool ok, string what)
        {
            if (!ok) throw new LabException($"The progress file has {what}, so nothing was imported.");
        }
        var latest = DateTimeOffset.UtcNow.AddDays(2);
        bool Time(DateTimeOffset t) => t.Year >= 2020 && t <= latest;
        static bool Text(string? s, int max = MaxText) => s is not null && s.Length <= max;
        static bool Named(string? s) => s is not null && Name().IsMatch(s);
        static bool All<T>(T[] items, int max, Func<T, bool> ok) => items.Length <= max && items.All(i => i is not null && ok(i));

        Require(file.Places is null || (file.Places.Count <= 1000 && file.Places.All(p => StoredKey().IsMatch(p.Key) && Text(p.Value, 5_000_000))),
            "something from the 3D places that cannot be read");
        Require(file.Settings is null || file.Settings.Count <= 200, "too many settings");
        Require(All(file.Attempts, 20_000, a => AttemptId().IsMatch(a.Id) && Named(a.ExerciseId)), "an attempt that cannot be read");
        Require(file.Attempts.DistinctBy(a => a.Id).Count() == file.Attempts.Length, "the same attempt twice");
        foreach (var a in file.Attempts)
        {
            Require(a.Status is "completed" or "walked" or "abandoned", "an attempt that was not finished");
            Require(Time(a.StartedAt) && Time(a.EndedAt) && a.EndedAt >= a.StartedAt.AddMinutes(-1), "an attempt with impossible dates");
            Require(Text(a.Hypothesis) && Text(a.Explanation), "text that is too long");
            Require(a.Hints is >= 0 and <= 200 && a.Score is null or >= 0 and <= 100 && a.Xp is >= 0 and <= 2000, "a score, XP or hint count out of range");
            Require(a.Status == "completed" ? a.Score is not null : a.Xp == 0 && !a.Resolved, "a result that does not match its status");
            Require(All(a.HintTimes, 200, h => h.Level is >= 0 and <= 1000 && Time(h.RequestedAt)), "a hint that cannot be read");
            Require(All(a.Events, 2000, e => Time(e.At) && Text(e.Action, 200) && Text(e.Result)), "a log entry that cannot be read");
            if (a.Result is { } r)
                Require(r.Card is not null && All(r.Card.Checks, 200, c => Text(c.Id, 200) && Text(c.Label, 1000))
                        && All(r.Card.Breakdown, 50, b => Text(b.Label, 500)) && Text(r.RootCause)
                        && All(r.LearningObjectives, 50, s => Text(s, 1000)) && All(r.Skills, 30, Named)
                        && (r.Takeaways is null || All(r.Takeaways, 50, s => Text(s, 1000))), "a result that cannot be read");
            if (a.Review is { } v)
                Require(Text(v.Verdict, 200) && Text(v.Strengths) && Text(v.Gaps) && Text(v.NextStep) && Text(v.Model, 300), "a review that cannot be read");
        }
        Require(All(file.Questions, 200_000, q => Named(q.QuestionId) && Named(q.Skill) && q.Difficulty is >= 0 and <= 10 && Time(q.At)
                    && Text(q.Prompt) && Text(q.Chosen) && Text(q.Answer) && Text(q.Source, 500)), "a question answer that cannot be read");
        Require(All(file.Lessons, 20_000, l => Named(l.LessonId) && l.Total is > 0 and <= 100 && l.Right >= 0 && l.Right <= l.Total && Time(l.At)),
            "a lesson result that cannot be read");
    }

    private ImportResult Add(Progress file)
    {
        var here = store.Attempts().Select(a => a.Id).ToHashSet();
        int added = 0, already = 0, unknown = 0;
        foreach (var a in file.Attempts)
        {
            if (here.Contains(a.Id)) { already++; continue; }
            // Work on a problem this copy does not have (made in Create, or from a newer version) cannot be shown.
            if (InvestigationKind.Find(a.ExerciseId) is null && library.Find(a.ExerciseId) is null) { unknown++; continue; }
            foreach (var h in a.HintTimes) store.SaveHint(new(a.Id, h.Level, h.RequestedAt));
            if (a.Review is not null) store.SaveReview(a.Id, a.Review);
            store.SaveAttempt(new AttemptRecord
            {
                Id = a.Id, ExerciseId = a.ExerciseId, ExerciseVersion = a.ExerciseVersion, Seed = a.Seed,
                // The VM it ran on is not part of the file.
                LabId = a.OnVm ? "imported" : null,
                Status = a.Status, StartedAt = a.StartedAt, EndedAt = a.EndedAt, Hypothesis = a.Hypothesis, Explanation = a.Explanation,
                Hints = a.Hints, Score = a.Score, Resolved = a.Resolved, Xp = a.Xp,
                ResultJson = a.Result is null ? "" : JsonSerializer.Serialize(a.Result, AppJson.Default.Debrief),
            });
            foreach (var e in a.Events) store.AddEvent(a.Id, e.Action, e.Result, e.Failed, e.At);
            added++;
        }

        var answered = store.QuestionAnswers().Select(q => (q.QuestionId, q.At.UtcTicks)).ToHashSet();
        var questions = 0;
        foreach (var q in file.Questions.OrderBy(q => q.At))
        {
            if (!answered.Add((QuestionBank.Current(q.QuestionId), q.At.UtcTicks))) { already++; continue; }
            store.AddQuestionAnswer(q);
            questions++;
        }

        var run = store.LessonRuns().Select(l => (l.LessonId, l.At.UtcTicks)).ToHashSet();
        var lessons = 0;
        foreach (var l in file.Lessons.OrderBy(l => l.At))
        {
            if (!run.Add((l.LessonId, l.At.UtcTicks))) { already++; continue; }
            store.AddLessonRun(l);
            lessons++;
        }
        var settings = AddSettings(file.Settings ?? []);
        return new(added, questions, lessons, already, unknown, file.Places is { Count: > 0 } places ? places : null, settings);
    }
}
