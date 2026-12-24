using System.Globalization;
using System.Text.Json;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Soc;

/// <summary>
/// A shift on the alert queue: several companies' logs, the alerts the rules raised on them, and the learner's verdicts,
/// timelines and reports. It is one attempt, so history, skills and the debrief work as they do elsewhere.
/// </summary>
public sealed class SocService(Store store, CaseStore cases, IInvestigationSource source, AttemptService attempts)
{
    private const int MostPins = 40;
    private readonly SemaphoreSlim _gate = new(1, 1);

    private static InvestigationKind Kind => InvestigationKind.Shift;

    public SocOverview Overview()
    {
        var mine = store.Attempts().Where(a => a.ExerciseId == Kind.ExerciseId).ToList();
        var done = mine.Where(a => a.Status == "completed").ToList();
        return new(source.Available, Kind.Difficulty, Kind.Minutes, Kind.Skills, done.Count, done.Max(a => a.Score),
            mine.LastOrDefault(a => a.Status == "active")?.Id);
    }

    public async Task<AttemptView> StartAsync(StartShift request)
    {
        var options = (request.Options ?? new()).Checked();
        var story = (request.Story ?? "").Trim();
        if (story.Length > 600) story = story[..600];
        var seed = request.Seed;
        var chosen = seed ?? Random.Shared.Next(1, 1_000_000);
        await _gate.WaitAsync();
        try
        {
            if (store.Attempts().Any(a => a.ExerciseId == Kind.ExerciseId && a.Status == "active"))
                throw new LabException("A shift is already open. Finish or stop it first.", 409);
            var id = Guid.NewGuid().ToString("n");
            var (shift, records) = await Task.Run(() => Build(chosen, options));
            cases.SaveShift(id, shift with { Story = story });
            store.SaveAttempt(new AttemptRecord
            {
                Id = id, ExerciseId = Kind.ExerciseId, ExerciseVersion = VersionFor(shift.Cases.Length), Seed = chosen, Status = "active", StartedAt = DateTimeOffset.UtcNow,
                WritingOptional = store.WritingOptional(),
            });
            store.AddEvent(id, "Started", $"{shift.Alerts.Length} alerts from {shift.Cases.Length} companies, over {records.ToString("N0", CultureInfo.InvariantCulture)} log records.");
            return attempts.Get(id);
        }
        finally { _gate.Release(); }
    }

    // The number of companies is kept on the attempt, because a short shift counts for less toward skills.
    private static int VersionFor(int companies) => 100 + companies;

    /// <summary>
    /// As many companies as asked for, some attacked and the rest not. The seed decides which cases, their order and every
    /// detail, so a shift can be made again. A kind repeats, as another company, only when too few are left to choose from.
    /// </summary>
    private (Shift, int Records) Build(int seed, ShiftOptions options)
    {
        var random = new Random(seed);
        var allowed = InvestigationKind.All.Where(k => !k.Linux && !options.Skip!.Contains(k.ExerciseId)).ToArray();
        if (allowed.Length == 0) throw new LabException("Leave at least one case ticked.");
        var easy = allowed.Where(k => k.Difficulty <= options.Hardest).ToArray();

        // Each side falls back to harder cases when none is easy enough, so there is still something to find.
        InvestigationKind[] Pool(bool attack)
        {
            var found = easy.Where(k => k.Intruder is not null == attack).ToArray();
            if (found.Length == 0) found = [.. allowed.Where(k => k.Intruder is not null == attack)];
            random.Shuffle(found);
            return found;
        }
        var attacks = Pool(true);
        var harmless = Pool(false);
        var attacked = attacks.Length == 0 ? 0 : harmless.Length == 0 ? options.Companies : options.Attacked(options.Companies);
        var chosen = Enumerable.Range(0, attacked).Select(i => attacks[i % attacks.Length])
            .Concat(Enumerable.Range(0, options.Companies - attacked).Select(i => harmless[i % harmless.Length])).ToArray();
        random.Shuffle(chosen);

        var list = new List<ShiftCase>();
        var alerts = new List<SocAlert>();
        var needed = new List<SocAlert>();
        var records = 0;
        foreach (var kind in chosen)
        {
            var generated = source.Generate(kind, random.Next(1, 1_000_000), CancellationToken.None);
            var id = Guid.NewGuid().ToString("n");
            var raised = DetectionRules.Run(id, generated.Events);
            if (raised.Count == 0) continue;
            cases.Save(id, generated);
            records += generated.Events.Length;
            list.Add(new ShiftCase(id, kind.ExerciseId));
            alerts.AddRange(raised);
            // A shortened queue still has something from every company, and a real alert from every attacked one.
            var real = new CaseFacts(kind, generated.File, generated.Events, [.. raised]).Real;
            var from = real.Length > 0 ? real : [.. raised];
            needed.Add(from[random.Next(from.Length)]);
        }
        if (alerts.Count == 0) throw new LabException("No alerts came out of these logs.", 500);

        if (options.MaxAlerts > 0 && alerts.Count > options.MaxAlerts)
        {
            var rest = alerts.Except(needed).ToArray();
            random.Shuffle(rest);
            alerts = [.. needed, .. rest.Take(Math.Max(0, options.MaxAlerts - needed.Count))];
        }

        // Numbered in a mixed order, so the queue does not group by company.
        var queue = alerts.ToArray();
        random.Shuffle(queue);
        return (new Shift([.. list], [.. queue.Select((a, i) => a with { Id = (i + 1).ToString(CultureInfo.InvariantCulture) })], [], [])
        {
            Options = options,
        }, records);
    }

    public ShiftView View(string attemptId)
    {
        var shift = Find(attemptId).Shift;
        var alerts = shift.Alerts.Select(a =>
        {
            var decision = shift.Decisions.GetValueOrDefault(a.Id);
            var guidance = shift.Options.Guidance;
            var hints = DetectionRules.Hints.GetValueOrDefault(a.Rule) ?? [];
            return new AlertView(a.Id, a.CaseId, a.Title, guidance ? a.Looks : "", a.Severity, a.Host, a.Time, a.Summary,
                guidance ? a.Search : null, a.Records.Length, decision?.Verdict ?? "", decision?.Note ?? "",
                [.. hints.Take(shift.Hints.GetValueOrDefault(a.Id))], shift.Options.Hints ? hints.Length : 0);
        }).ToArray();
        var sheets = shift.Cases.Select(c =>
        {
            var file = File(c.Id);
            var events = cases.Events(c.Id);
            var work = shift.Work.GetValueOrDefault(c.Id);
            var pins = work?.Timeline ?? [];
            var byId = pins.Length == 0 ? [] : events.ToDictionary(e => e.Id);
            return new CaseSheet(c.Id, file.Organization, file.Domain, file.TimeZone, file.WindowStart, file.Days, events.Length,
                [.. events.Select(e => e.Source).Distinct().Order(StringComparer.Ordinal)],
                [.. events.Select(e => e.Host).Distinct().Order(StringComparer.Ordinal)],
                [.. pins.Where(p => byId.ContainsKey(p.Record)).Select(p => new PinView(p, byId[p.Record])).OrderBy(p => p.Event.Time, StringComparer.Ordinal)],
                work?.Address ?? "", work?.Account ?? "", work?.Host ?? "");
        }).ToArray();
        return new ShiftView(alerts, sheets, shift.Options.Guidance, shift.Story);
    }

    /// <summary>The next hint on an alert. It costs points, as hints do everywhere.</summary>
    public async Task<ShiftView> HintAsync(string attemptId, string alertId)
    {
        await _gate.WaitAsync();
        try
        {
            var (attempt, shift) = Active(attemptId);
            if (!shift.Options.Hints) throw new LabException("This shift was started without hints.", 409);
            var alert = shift.Alerts.FirstOrDefault(a => a.Id == alertId) ?? throw new LabException("Unknown alert.", 404);
            var taken = shift.Hints.GetValueOrDefault(alert.Id);
            if (taken >= (DetectionRules.Hints.GetValueOrDefault(alert.Rule)?.Length ?? 0))
                throw new LabException("There are no more hints for this alert.", 409);
            shift.Hints[alert.Id] = taken + 1;
            cases.SaveShift(attempt.Id, shift);
            store.SaveHint(new HintRecord(attempt.Id, InvestigationService.HintKey(int.Parse(alert.Id, CultureInfo.InvariantCulture) - 1, taken), DateTimeOffset.UtcNow));
            store.SaveAttempt(attempt with { Hints = store.Hints(attempt.Id).Count });
            store.AddEvent(attempt.Id, $"Asked for a hint on alert {alert.Id}", $"{Scoring.HintPenalty} points off the score.");
            return View(attemptId);
        }
        finally { _gate.Release(); }
    }

    public void RequireCase(string attemptId, string caseId)
    {
        if (Find(attemptId).Shift.Cases.All(c => c.Id != caseId)) throw new LabException("That company is not in this shift.", 404);
    }

    public (SocAlert Alert, LogEvent[] Records) Alert(string attemptId, string alertId)
    {
        var alert = Find(attemptId).Shift.Alerts.FirstOrDefault(a => a.Id == alertId) ?? throw new LabException("Unknown alert.", 404);
        var wanted = alert.Records.ToHashSet();
        return (alert, [.. cases.Events(alert.CaseId).Where(e => wanted.Contains(e.Id))]);
    }

    public LogPage Query(string attemptId, string caseId, LogQuery query)
    {
        RequireCase(attemptId, caseId);
        return InvestigationService.Search(cases.Events(caseId), query);
    }

    /// <summary>Saves verdicts, timelines and reports as they are made.</summary>
    public async Task<ShiftView> SaveAsync(string attemptId, ShiftWork work)
    {
        await _gate.WaitAsync();
        try
        {
            var (attempt, shift) = Active(attemptId);
            static string Trim(string? text, int most) => (text ?? "").Trim() is var t && t.Length > most ? t[..most] : (text ?? "").Trim();

            var decisions = (work.Decisions ?? []).Where(d => d.Value is not null && shift.Alerts.Any(a => a.Id == d.Key))
                .ToDictionary(d => d.Key, d => new AlertDecision(
                    d.Value.Verdict is ShiftGrading.Escalate or ShiftGrading.Close ? d.Value.Verdict : "", Trim(d.Value.Note, 500)));
            var sheets = (work.Work ?? []).Where(w => w.Value is not null && shift.Cases.Any(c => c.Id == w.Key))
                .ToDictionary(w => w.Key, w => new CaseWork(
                    [.. (w.Value.Timeline ?? []).Where(p => p is not null).DistinctBy(p => p.Record).Take(MostPins).Select(p => new Pin(Trim(p.Record, 100), Trim(p.Note, 300)))],
                    Trim(w.Value.Address, 100), Trim(w.Value.Account, 100), Trim(w.Value.Host, 100)));
            cases.SaveShift(attempt.Id, shift with { Decisions = decisions, Work = sheets });
            return View(attemptId);
        }
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> SubmitAsync(string attemptId, SubmitShift request)
    {
        var text = (request.Explanation ?? "").Trim();
        if (text.Length > 8000 || (text.Length < AttemptService.MinimumExplanation && !Find(attemptId).Attempt.WritingOptional))
            throw new LabException($"Sum up the shift for whoever takes over, in at least {AttemptService.MinimumExplanation} characters.");
        await _gate.WaitAsync();
        try
        {
            var (attempt, shift) = Active(attemptId);
            var open = shift.Alerts.Count(a => shift.Decisions.GetValueOrDefault(a.Id)?.Verdict is not (ShiftGrading.Escalate or ShiftGrading.Close));
            if (open > 0) throw new LabException($"Close or escalate every alert first. {open} still open.", 409);

            var results = new List<QuestionResult>();
            var happened = new List<string>();
            var missed = false;
            foreach (var one in shift.Cases)
            {
                var kind = InvestigationKind.Find(one.ExerciseId) ?? throw new LabException("This shift used a case that is no longer installed.", 410);
                var file = File(one.Id);
                var events = cases.Events(one.Id);
                var facts = new CaseFacts(kind, file, events, [.. shift.Alerts.Where(a => a.CaseId == one.Id)]);
                results.AddRange(ShiftGrading.Case(shift, one, file, events, facts, out var lost));
                missed |= lost;
                happened.Add($"{file.Organization}: {file.WhatHappened}");
            }

            var solvedBefore = store.Attempts().Any(a => a.ExerciseId == Kind.ExerciseId && a.Resolved);
            var card = ShiftGrading.Score(Kind.Difficulty, [.. results], attempt.Hints, missed, solvedBefore);
            // A short shift pays less.
            card = card with { Xp = (int)(card.Xp * Scoring.ShiftShare(attempt.ExerciseVersion)) };
            var debrief = new Debrief(card, string.Join("\n\n", happened),
                ["Decide from the logs whether an alert is a real threat.", "Put the records of an incident in order.", "Report who did what, where."],
                Kind.Skills, [.. results]);
            store.SaveAttempt(attempt with
            {
                Status = "completed", EndedAt = DateTimeOffset.UtcNow, Explanation = text, Score = card.Score, Resolved = card.Resolved,
                Xp = card.Xp, ResultJson = JsonSerializer.Serialize(debrief, AppJson.Default.Debrief),
            });
            store.AddEvent(attemptId, "Handed over the shift",
                $"{results.Count(r => r.Correct)} of {results.Count} points matched the record. Score {card.Score}, {card.Xp} XP.");
            return attempts.Get(attemptId);
        }
        finally { _gate.Release(); }
    }

    private CaseFile File(string caseId) => cases.Find(caseId) ?? throw new LabException("The files for this shift are gone.", 410);

    private (AttemptRecord Attempt, Shift Shift) Find(string attemptId)
    {
        var attempt = store.FindAttempt(attemptId);
        if (attempt is null || attempt.ExerciseId != Kind.ExerciseId) throw new LabException("Unknown shift.", 404);
        return (attempt, cases.FindShift(attemptId) ?? throw new LabException("The files for this shift are gone.", 410));
    }

    private (AttemptRecord Attempt, Shift Shift) Active(string attemptId)
    {
        var found = Find(attemptId);
        return found.Attempt.Status == "active" ? found : throw new LabException("This shift is no longer open.", 409);
    }
}

public static class SocApi
{
    public static void MapSoc(this RouteGroupBuilder api)
    {
        api.MapGet("/soc", (SocService s) => s.Overview());
        api.MapPost("/soc/shifts", (StartShift r, SocService s) => s.StartAsync(r));
        api.MapPost("/soc/shifts/{id}/hints", (string id, AlertHint r, SocService s) => s.HintAsync(id, r.AlertId));
        api.MapGet("/soc/shifts/{id}", (string id, SocService s) => s.View(id));
        api.MapGet("/soc/shifts/{id}/cases/{caseId}/logs", (string id, string caseId, string? source, string? host, int? eventId, string? text,
            string? groupBy, int? offset, SocService s) => s.Query(id, caseId, new(source, host, eventId, text, groupBy, offset ?? 0)));
        api.MapPut("/soc/shifts/{id}", (string id, ShiftWork w, SocService s) => s.SaveAsync(id, w));
        api.MapPost("/soc/shifts/{id}/submit", (string id, SubmitShift r, SocService s) => s.SubmitAsync(id, r));
    }
}
