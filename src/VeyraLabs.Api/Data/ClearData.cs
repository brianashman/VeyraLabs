using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Data;

/// <summary>
/// One kind of thing Veyra Labs keeps, which can be deleted on its own. <c>Items</c> says what is in it,
/// <c>Note</c> what deleting it does, and <c>Warning</c> what the learner should read before choosing it.
/// </summary>
public sealed record DataPart(string Id, string Group, string Label, string Items, string Note, long Bytes, bool Empty, string Warning = "");

public sealed record DataSummary(string Folder, DataPart[] Parts, string Blocker, string Phrase);

public sealed record ClearRequest(string Phrase, string[] Parts);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(DataSummary))]
[JsonSerializable(typeof(ClearRequest))]
public sealed partial class DataJson : JsonSerializerContext;

/// <summary>
/// Sizes and deletes Veyra Labs' own data, a part at a time. Only files the app is known to write are touched,
/// because the data folder can be any folder. VMs, snapshots and AI models belong to other programs and are
/// never touched.
/// </summary>
public sealed partial class DataCleaner(string folder, Store store, ExerciseLibrary library, AttemptService attempts,
    CaseStore cases, VmwareLabs labs, TerminalRegistry terminals, JobLog jobs, UbuntuImage download)
{
    public const string Phrase = "delete my data";

    private const string Work = "Your work", Setup = "App setup", Files = "Downloads and keys";

    private static readonly string[] AttemptTables = ["hints", "reviews", "tutor_messages", "sim_states", "events", "writing_optional"];
    private static readonly string[] QuestionTables = ["question_answers", "shown_questions", "model_questions"];
    private static readonly string[] LessonTables = ["lesson_runs"];
    private static readonly string[] ChatTables = ["chat_sessions", "chat_messages"];
    private static readonly string[] LabTables = ["labs", "lab_systems"];
    private static readonly string[] ActivityTables = ["jobs"];
    // What happened to the servers in the office. The rest of the 3D places is kept by the browser.
    private static readonly string[] PlaceTables = ["night_racks"];

    /// <summary>Every table a part here deletes from. A test fails when the database has one that is not listed.</summary>
    public static readonly string[] Tables = ["attempts", .. AttemptTables, .. QuestionTables, .. LessonTables,
        .. ChatTables, .. LabTables, .. ActivityTables, .. PlaceTables, "settings", "custom_exercises", "removed_exercises"];

    private readonly SemaphoreSlim _gate = new(1, 1);

    [GeneratedRegex(@"^[0-9a-f]{32}(\.json|\.logs\.json\.gz|\.shift\.json)(\.tmp)?$")]
    private static partial Regex CaseFileName();

    private IEnumerable<string> Existing(params string[] relative) =>
        relative.Select(r => Path.Combine(folder, r)).Where(File.Exists);

    // Which tuning goals were met.
    private IEnumerable<string> Tuning => Existing("tuning.json");
    private IEnumerable<string> VmSettings => Existing("auto-vm.json");
    // Also the one in a folder the learner chose, when this app is what put it there.
    private IEnumerable<string> Image => Existing(Path.Combine("images", UbuntuImage.FileName), Path.Combine("images", UbuntuImage.FileName + ".part"))
        .Concat(new[] { download.FilePath, Path.Combine(download.Folder, UbuntuImage.FileName + ".part") }
            .Where(f => File.Exists(f) && MadeFiles.Contains(folder, f)))
        .Distinct(StringComparer.OrdinalIgnoreCase);
    private IEnumerable<string> FailedBuilds =>
        Existing(Path.Combine("images", "last-failed-vmware.log"), Path.Combine("images", "last-failed-console.log"));
    private IEnumerable<string> Key => Existing(Path.Combine("ssh", "veyralabs_ed25519"), Path.Combine("ssh", "veyralabs_ed25519.pub"));

    private IEnumerable<string> CaseFiles
    {
        get
        {
            var directory = Path.Combine(folder, "investigations");
            return Directory.Exists(directory)
                ? Directory.EnumerateFiles(directory).Where(f => CaseFileName().IsMatch(Path.GetFileName(f)))
                : [];
        }
    }

    private static long Size(IEnumerable<string> files) => files.Sum(f => new FileInfo(f) is { Exists: true } info ? info.Length : 0);

    private static string Count(int n, string one, string? many = null) => $"{n} {(n == 1 ? one : many ?? one + "s")}";

    /// <summary>Which part an attempt belongs to.</summary>
    private string Kind(AttemptRecord attempt) =>
        InvestigationKind.Find(attempt.ExerciseId) is not null ? "investigations"
        : library.Find(attempt.ExerciseId)?.Project == true ? "projects" : "problems";

    private long Bytes(IReadOnlySet<string> attemptIds) =>
        store.Measure("attempts", "id", attemptIds).Bytes + AttemptTables.Sum(t => store.Measure(t, "attempt_id", attemptIds).Bytes);

    private DataPart Attempted(string id, string label, string one, string many, string note, List<AttemptRecord> all, long extra = 0)
    {
        var mine = all.Where(a => Kind(a) == id).ToArray();
        var onVm = mine.Where(a => a.LabId is not null && (a.Status is "active" or "paused" || a.SaveName.Length > 0)).ToArray();
        var warning = onVm.Length == 0 ? ""
            : $"{Count(onVm.Length, "one is", "are")} open or saved on a VM " +
              $"({string.Join(", ", onVm.Select(a => library.Find(a.ExerciseId)?.Title ?? a.ExerciseId).Distinct())}). " +
              "It stays on the VM and Veyra Labs forgets it. Restore the VM from its snapshot to clean it.";
        var bytes = Bytes(mine.Select(a => a.Id).ToHashSet()) + extra;
        return new(id, Work, label, Count(mine.Length, one, many), note, bytes, mine.Length == 0 && extra == 0, warning);
    }

    private DataPart Tabled(string id, string group, string label, string items, string note, int rows, params string[] tables) =>
        new(id, group, label, items, note, tables.Sum(t => store.Measure(t).Bytes), rows == 0);

    public DataSummary Summary()
    {
        var all = store.Attempts();
        var answers = store.QuestionAnswers().Count;
        var made = store.CustomExercises().Count;
        var chats = store.ChatSessions().Count;
        var registered = store.Labs().Count;
        var logged = store.Measure("jobs").Rows;
        var lessons = LessonTables.Sum(t => store.Measure(t).Rows);
        var caseBytes = Size(CaseFiles);
        var ai = store.Measure("settings", "key", new HashSet<string> { "ai" });
        var preferences = PreferenceKeys();
        var restored = store.RemovedExercises().Count;

        DataPart[] parts =
        [
            Attempted("problems", "Problem history", "attempt", "attempts", "Scores, XP, hints, tutor chats and saved simulated servers.", all),
            Attempted("projects", "Project history", "attempt", "attempts", "Your scores and progress on projects.", all),
            Attempted("investigations", "Investigations and SOC shifts", "attempt", "attempts", "Answers, scores and the generated logs.", all, caseBytes + Size(Tuning)),
            new("places", Work, "3D places and office", "Saved rooms and reports",
                "Your progress on every job, the rooms as you left them, saved reports and what people remember. Attempts started in a room are under problem history or investigations.",
                PlaceTables.Sum(t => store.Measure(t).Bytes), PlaceTables.Sum(t => store.Measure(t).Rows) == 0),
            Tabled("questions", Work, "Questions", Count(answers, "answer"), "Answers, the review schedule and questions your model wrote.", answers, QuestionTables),
            Tabled("lessons", Work, "Lessons", Count(lessons, "knowledge check"), "Your results on lesson checks, and the place jobs you solved by hand.", lessons, LessonTables),
            Tabled("create", Work, "Create chats", Count(chats, "session"), "The conversations and attached pictures. Problems you added from them stay.", chats, ChatTables),
            Tabled("made", Work, "Problems and projects you made", Count(made, "item"), "Ones you keep history for are only hidden, so History still reads.", made, "custom_exercises"),
            new("preferences", Setup, "Appearance and preferences", "Theme, layout, 3D and VM options",
                restored > 0 ? $"Back to defaults, including 3D keys, sound and picture, and {Count(restored, "deleted built-in problem")} come back."
                    : "Back to defaults, including 3D keys, sound and picture.",
                store.Measure("settings", "key", preferences).Bytes + Size(VmSettings), preferences.Count == 0 && restored == 0 && Size(VmSettings) == 0),
            new("ai", Setup, "AI settings and API key", ai.Rows == 0 ? "Not set" : "Server, model and key", "The models themselves are not touched.", ai.Bytes, ai.Rows == 0),
            new("labs", Setup, "Lab VM registrations", Count(registered, "VM"), "Veyra Labs forgets the VMs. The VMs and their snapshots are not deleted.", store.Measure("labs").Bytes, registered == 0),
            new("activity", Setup, "Activity log", Count(logged, "entry", "entries"), "The list of what ran in the background, and logs of a VM that failed to build.",
                ActivityTables.Sum(t => store.Measure(t).Bytes) + Size(FailedBuilds), logged == 0 && !FailedBuilds.Any()),
            new("image", Files, "Downloaded Ubuntu image", Image.Any() ? "Downloaded" : "Not downloaded", "Creating a VM automatically downloads it again.", Size(Image), !Image.Any()),
            new("key", Files, "Lab SSH key", Key.Any() ? "Present" : "Not made", "", Size(Key), !Key.Any(),
                Key.Any() ? "Without the key Veyra Labs cannot sign in to VMs set up with it. Their setup would have to be run again." : ""),
        ];

        return new(folder, parts, Blocker(all), Phrase);
    }

    // Everything in settings apart from the AI server, which is its own part, and the summary made from history.
    private HashSet<string> PreferenceKeys() => store.Keys("settings", "key").Where(k => k is not ("ai" or "skill-summary")).ToHashSet();

    private string Blocker(List<AttemptRecord> all)
    {
        if (jobs.List().FirstOrDefault(j => j.EndedAt is null) is { } job) return $"Wait for \"{job.Title}\" to finish first.";
        if (labs.Activity.Status.Step is { } step) return $"Wait for the lab to finish first: {step}";
        if (all.Any(a => a.Status == "preparing")) return "Wait for the problem being set up to finish first.";
        if (store.Labs().Any(l => terminals.InUse(l.Id))) return "Close the open VM terminal first.";
        return "";
    }

    public async Task<DataSummary> ClearAsync(ClearRequest request)
    {
        if (request.Phrase != Phrase) throw new LabException($"Type \"{Phrase}\" to confirm.");
        await _gate.WaitAsync();
        try
        {
            var summary = Summary();
            var chosen = (request.Parts ?? []).ToHashSet();
            if (chosen.Count == 0 || chosen.Except(summary.Parts.Select(p => p.Id)).Any()) throw new LabException("Choose what to delete.");
            if (summary.Blocker.Length > 0) throw new LabException(summary.Blocker, 409);
            // Forgetting a VM while its problem is kept would leave work that can never be finished.
            if (chosen.Contains("labs") && store.Attempts().Any(a => a.LabId is not null && !chosen.Contains(Kind(a))
                    && (a.Status is "active" or "paused" || a.NeedsRestore)))
                throw new LabException("A VM still has a problem open or saved on it. Restore it and finish or give up first, or delete that history too.", 409);

            var failed = new List<string>();
            var files = new List<string>();
            if (chosen.Contains("investigations")) files.AddRange(CaseFiles.Concat(Tuning));
            if (chosen.Contains("preferences")) files.AddRange(VmSettings);
            if (chosen.Contains("image")) files.AddRange(Image);
            if (chosen.Contains("key")) files.AddRange(Key);
            if (chosen.Contains("activity")) files.AddRange(FailedBuilds);
            foreach (var file in files)
            {
                try { File.Delete(file); }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException) { failed.Add(Path.GetFileName(file)); }
            }

            DeleteRows(chosen);

            return failed.Count == 0 ? Summary()
                : throw new LabException($"The rest is deleted, but these files are in use and remain: {string.Join(", ", failed)}.", 500);
        }
        finally { _gate.Release(); }
    }

    private void DeleteRows(HashSet<string> chosen)
    {
        // Sorted into parts before anything goes, because the sorting reads the exercises.
        var ids = store.Attempts().Where(a => chosen.Contains(Kind(a))).Select(a => a.Id).ToHashSet();
        foreach (var table in AttemptTables) store.DeleteRows(table, "attempt_id", ids);
        store.DeleteRows("attempts", "id", ids);
        attempts.Forget(ids);
        if (chosen.Contains("investigations")) cases.Forget();

        if (chosen.Contains("questions")) foreach (var table in QuestionTables) store.DeleteRows(table);
        if (chosen.Contains("lessons")) foreach (var table in LessonTables) store.DeleteRows(table);
        if (chosen.Contains("create")) store.DeleteChatSessions();
        if (chosen.Contains("made")) DeleteMade();
        if (chosen.Contains("preferences"))
        {
            store.DeleteRows("settings", "key", PreferenceKeys());
            foreach (var id in store.RemovedExercises()) if (!library.IsCustom(id)) library.SetHidden(id, false);
            store.DeleteRows("removed_exercises");
        }
        if (chosen.Contains("ai")) store.DeleteRows("settings", "key", ["ai"]);
        if (chosen.Contains("labs")) foreach (var table in LabTables) store.DeleteRows(table);
        if (chosen.Contains("activity")) foreach (var table in ActivityTables) store.DeleteRows(table);
        if (chosen.Contains("places")) foreach (var table in PlaceTables) store.DeleteRows(table);
        // It describes the history, so it goes whenever any of the history does.
        if (chosen.Overlaps(["problems", "projects", "investigations", "places", "questions", "lessons"]))
            store.DeleteRows("settings", "key", ["skill-summary"]);
        store.Compact();
    }

    private void DeleteMade()
    {
        var used = store.Attempts().Select(a => a.ExerciseId).ToHashSet();
        foreach (var id in store.Keys("custom_exercises", "id"))
        {
            if (used.Contains(id))
            {
                store.HideCustomExercise(id, true);
                library.SetHidden(id, true);
            }
            else
            {
                store.DeleteRows("custom_exercises", "id", [id]);
                library.Forget(id);
            }
        }
    }
}
