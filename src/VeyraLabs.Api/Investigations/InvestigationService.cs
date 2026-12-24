using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Investigations;

public sealed record InvestigationSummary(string Id, string Title, string Teaser, int Difficulty, int EstimatedMinutes,
    int Attempts, bool Solved, int? BestScore, string? OpenAttemptId, string[] Skills);
public sealed record InvestigationList(bool Available, InvestigationSummary[] Investigations);

public sealed record QuestionView(string Id, string Prompt, string Type, CaseOption[] Options, string[] Hints, int HintCount);
public sealed record CaseView(string Briefing, string Organization, string Domain, string TimeZone, string WindowStart, int Days,
    int Records, string[] Sources, string[] Hosts, QuestionView[] Questions, CaseOption[] Stages, AlertStart? Alert = null);

/// <summary>Where the logs open: the alert the request is about, and how far down its computer's records it is.</summary>
public sealed record AlertStart(string Title, string Host, string Time, string[] Records, int Offset);

public sealed record LogQuery(string? Source, string? Host, int? EventId, string? Text, string? GroupBy, int Offset);
public sealed record LogGroup(string Value, int Count);
public sealed record LogPage(int Total, LogEvent[] Events, string[] Fields, LogGroup[] Groups, int Distinct);

/// <summary>What the learner answered, beside the truth. Shown only after submission.</summary>
public sealed record QuestionResult(string Id, string Prompt, bool Correct, string Given, string Answer, string Explanation, LogEvent[] Evidence);

public sealed record SubmitInvestigation(Dictionary<string, string> Answers, string Explanation);
public sealed record StartInvestigation(string Id, int? Seed = null);
public sealed record QuestionRequest(string QuestionId);

/// <summary>Generate, explore, conclude, grade. Results land in the same history and skills as the server problems.</summary>
public sealed partial class InvestigationService(Store store, CaseStore cases, IInvestigationSource source, AttemptService attempts)
{
    public const int PageSize = 100;
    private const int Groups = 50;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public InvestigationList List()
    {
        var all = store.Attempts().ToLookup(a => a.ExerciseId);
        return new(source.Available, InvestigationKind.All.Select(k =>
        {
            var done = all[k.ExerciseId].Where(a => a.Status == "completed").ToList();
            return new InvestigationSummary(k.ExerciseId, k.Title, k.Teaser, k.Difficulty, k.Minutes, done.Count,
                done.Any(a => a.Resolved), done.Max(a => a.Score), all[k.ExerciseId].LastOrDefault(a => a.Status == "active")?.Id, k.Skills);
        }).ToArray());
    }

    public async Task<AttemptView> StartAsync(string id, int? seed)
    {
        var kind = InvestigationKind.Find(id) ?? throw new LabException("Unknown investigation.", 404);
        var chosen = seed ?? Random.Shared.Next(1, 1_000_000);
        await _gate.WaitAsync();
        try
        {
            var generated = await Task.Run(() => source.Generate(kind, chosen, CancellationToken.None));
            var attempt = new AttemptRecord
            {
                Id = Guid.NewGuid().ToString("n"), ExerciseId = kind.ExerciseId, ExerciseVersion = 1, Seed = chosen,
                Status = "active", StartedAt = DateTimeOffset.UtcNow, WritingOptional = store.WritingOptional(),
            };
            cases.Save(attempt.Id, generated);
            store.SaveAttempt(attempt);
            store.AddEvent(attempt.Id, "Started", $"Veyra generated {generated.Events.Length.ToString("N0", CultureInfo.InvariantCulture)} log records to investigate.");
            return attempts.Get(attempt.Id);
        }
        finally { _gate.Release(); }
    }

    public CaseView Case(string attemptId)
    {
        var (attempt, file) = Find(attemptId);
        var events = cases.Events(attemptId);
        var taken = store.Hints(attemptId).Select(h => h.Level).ToHashSet();
        return new CaseView(file.Briefing, file.Organization, file.Domain, file.TimeZone, file.WindowStart, file.Days, events.Length,
            events.Select(e => e.Source).Distinct().Order(StringComparer.Ordinal).ToArray(),
            events.Select(e => e.Host).Distinct().Order(StringComparer.Ordinal).ToArray(),
            file.Questions.Select((q, i) => new QuestionView(q.Id, q.Prompt, q.Type, q.Options,
                q.Hints.Where((_, level) => taken.Contains(HintKey(i, level))).ToArray(), q.Hints.Length)).ToArray(),
            Stages.All, Alert(InvestigationKind.Find(attempt.ExerciseId), events));
    }

    /// <summary>The first alert of the kind the request is about, with a few earlier records of the same computer above it.</summary>
    internal static AlertStart? Alert(InvestigationKind? kind, LogEvent[] events)
    {
        if (kind?.Opens is not { } rule) return null;
        if (Soc.DetectionRules.Run("", events).FirstOrDefault(a => a.Rule == rule) is not { } alert) return null;
        var marked = alert.Records.ToHashSet();
        var first = events.Where(e => e.Host == alert.Host).TakeWhile(e => !marked.Contains(e.Id)).Count();
        return new AlertStart(alert.Title, alert.Host, alert.Time, alert.Records, Math.Max(0, first - 5));
    }

    /// <summary>
    /// Filtered records in time order. Every word of the search must appear in the record, and "Name=value" matches a field,
    /// so "LogonType=10" works. Grouping counts the matches by one field, the way an analyst pivots.
    /// </summary>
    public LogPage Query(string attemptId, LogQuery query)
    {
        Find(attemptId);
        return Search(cases.Events(attemptId), query);
    }

    internal static LogPage Search(LogEvent[] events, LogQuery query)
    {
        // Quotes keep a value with spaces together: CommandLine="net user /domain".
        var words = Terms().Matches(query.Text ?? "").Select(m => m.Value.Replace("\"", "")).Where(w => w.Length > 0).Take(10).ToArray();
        var matches = events.Where(e =>
            (string.IsNullOrEmpty(query.Source) || e.Source == query.Source)
            && (string.IsNullOrEmpty(query.Host) || e.Host == query.Host)
            && (query.EventId is null || e.EventId == query.EventId)
            && words.All(w => Contains(e, w))).ToList();

        var groups = Array.Empty<LogGroup>();
        var distinct = 0;
        if (!string.IsNullOrEmpty(query.GroupBy))
        {
            var counted = matches.Select(e => e.Fields.FirstOrDefault(f => f.Name == query.GroupBy)?.Value)
                .Where(v => !string.IsNullOrEmpty(v)).GroupBy(v => v!, StringComparer.OrdinalIgnoreCase)
                .Select(g => new LogGroup(g.Key, g.Count())).OrderByDescending(g => g.Count).ThenBy(g => g.Value, StringComparer.Ordinal).ToList();
            distinct = counted.Count;
            groups = [.. counted.Take(Groups)];
        }

        var offset = Math.Clamp(query.Offset, 0, Math.Max(0, matches.Count - 1));
        return new LogPage(matches.Count, matches.Skip(offset).Take(PageSize).ToArray(),
            matches.SelectMany(e => e.Fields.Select(f => f.Name)).Distinct().Order(StringComparer.OrdinalIgnoreCase).ToArray(), groups, distinct);
    }

    [GeneratedRegex("""(?:[^\s"]+|"[^"]*"?)+""")]
    private static partial Regex Terms();

    private static bool Contains(LogEvent e, string word)
    {
        const StringComparison Ignore = StringComparison.OrdinalIgnoreCase;
        var split = word.IndexOf('=');
        if (split > 0)
        {
            var name = word[..split];
            var value = word[(split + 1)..];
            return e.Fields.Any(f => f.Name.Equals(name, Ignore) && f.Value.Contains(value, Ignore));
        }
        return e.Summary.Contains(word, Ignore) || e.Host.Contains(word, Ignore) || e.Id.Equals(word, Ignore)
            || e.Fields.Any(f => f.Value.Contains(word, Ignore));
    }

    public CaseView RequestHint(string attemptId, string questionId)
    {
        // Held with submitting: a hint saved afterwards would write the finished attempt back as open.
        _gate.Wait();
        try { return TakeHint(attemptId, questionId); }
        finally { _gate.Release(); }
    }

    private CaseView TakeHint(string attemptId, string questionId)
    {
        var (attempt, file) = Active(attemptId);
        if (attempt.Hypothesis.Length == 0 && !attempt.WritingOptional) throw new LabException("Write down your hypothesis before asking for a hint.", 409);
        var index = Array.FindIndex(file.Questions, q => q.Id == questionId);
        if (index < 0) throw new LabException("Unknown question.", 404);
        var taken = store.Hints(attemptId).Select(h => h.Level).ToHashSet();
        var level = Enumerable.Range(0, file.Questions[index].Hints.Length).Where(l => !taken.Contains(HintKey(index, l))).Select(l => (int?)l).FirstOrDefault()
            ?? throw new LabException("There are no more hints for this question.", 409);
        store.SaveHint(new HintRecord(attemptId, HintKey(index, level), DateTimeOffset.UtcNow));
        store.SaveAttempt(attempt with { Hints = store.Hints(attemptId).Count });
        store.AddEvent(attemptId, $"Asked for a hint on question {index + 1}", $"{Scoring.HintPenalty} points off the score.");
        return Case(attemptId);
    }

    /// <summary>One number per question and hint level, for the shared hint table.</summary>
    internal static int HintKey(int question, int level) => (question + 1) * 10 + level + 1;

    public async Task<AttemptView> SubmitAsync(string attemptId, SubmitInvestigation request)
    {
        var text = (request.Explanation ?? "").Trim();
        if (text.Length > 8000 || (text.Length < AttemptService.MinimumExplanation && !attempts.Find(attemptId).WritingOptional))
            throw new LabException($"Explain what happened and the evidence for it in at least {AttemptService.MinimumExplanation} characters.");
        await _gate.WaitAsync();
        try
        {
            var (attempt, file) = Active(attemptId);
            var events = cases.Events(attemptId).ToDictionary(e => e.Id);
            var results = file.Questions.Select(q =>
            {
                var given = (request.Answers?.GetValueOrDefault(q.Id) ?? "").Trim();
                if (given.Length > 500) given = given[..500];
                string Display(string value) => q.Options.FirstOrDefault(o => o.Id == value)?.Text
                    ?? (events.TryGetValue(value, out var e) ? $"{e.Time[..19].Replace('T', ' ')} {e.Host}: {e.Summary}" : value);
                return new QuestionResult(q.Id, q.Prompt, Grading.Correct(q, given), Display(given), Display(q.Answer), q.Explanation,
                    q.Evidence.Take(5).Select(events.GetValueOrDefault).OfType<LogEvent>().ToArray());
            }).ToArray();

            var kind = InvestigationKind.Find(attempt.ExerciseId)!;
            var solvedBefore = store.Attempts().Any(a => a.ExerciseId == attempt.ExerciseId && a.Resolved);
            var card = Grading.Score(kind.Difficulty, results, attempt.Hints, solvedBefore);
            var debrief = new Debrief(card, file.WhatHappened, file.Objectives, kind.Skills, results);
            store.SaveAttempt(attempt with
            {
                Status = "completed", EndedAt = DateTimeOffset.UtcNow, Explanation = text, Score = card.Score, Resolved = card.Resolved,
                Xp = card.Xp, ResultJson = JsonSerializer.Serialize(debrief, AppJson.Default.Debrief),
            });
            store.AddEvent(attemptId, "Submitted for grading",
                $"{results.Count(r => r.Correct)} of {results.Length} answers matched the record. Score {card.Score}, {card.Xp} XP.");
            return attempts.Get(attemptId);
        }
        finally { _gate.Release(); }
    }

    private (AttemptRecord, CaseFile) Find(string attemptId)
    {
        var attempt = store.FindAttempt(attemptId);
        if (attempt is null || InvestigationKind.Find(attempt.ExerciseId) is not { } kind || kind == InvestigationKind.Shift) throw new LabException("Unknown investigation.", 404);
        return (attempt, cases.Find(attemptId) ?? throw new LabException("The files for this investigation are gone.", 410));
    }

    private (AttemptRecord, CaseFile) Active(string attemptId)
    {
        var found = Find(attemptId);
        return found.Item1.Status == "active" ? found : throw new LabException("This investigation is no longer open.", 409);
    }
}
