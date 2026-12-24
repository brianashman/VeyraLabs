using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

// Ending an attempt: check, score and abandon.
public sealed partial class AttemptService
{
    public async Task<AttemptView> SubmitAsync(string id, string explanation)
    {
        var text = (explanation ?? "").Trim();
        if (text.Length > 8000 || (text.Length < MinimumExplanation && !Walked(id) && !Find(id).WritingOptional))
            throw new LabException($"Explain the cause and your fix in at least {MinimumExplanation} characters.");
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
            RequirePower(attempt);
            // Another server being down is never graded.
            if (attempt.LabId is null && Environment(attempt) is SimulatedLab own) own.Machine.CutOffFrom = null;
            var outcomes = await Recording(id, "Checking the work failed", () => RunChecksAsync(Environment(attempt), exercise));
            // After a restart the work shown before it still counts for the score, never for whether the server works now.
            string[] kept = Consequences.ServerOf(exercise.Id) is { } rackName && Rack(rackName, id) is { Returned: true } returned
                ? returned.Kept : [];
            var before = outcomes.Select(o => o with { Passed = o.Passed || kept.Contains(o.Id) }).ToArray();
            outcomes = [.. outcomes.Zip(before, (now, then) => now.Collateral ? then : now)];
            // A hint or hypothesis can be saved while the VM is busy, so the row is read again before it is written.
            attempt = Find(id);
            var solvedBefore = store.Attempts().Any(a => a.ExerciseId == attempt.ExerciseId && a.Resolved);
            var card = Scoring.KeepShownWork(Scoring.Score(exercise.Difficulty, outcomes, attempt.Hints, solvedBefore, exercise.Project),
                Scoring.Score(exercise.Difficulty, before, attempt.Hints, solvedBefore, exercise.Project));
            // Work the app played is practice: the machine is still checked, but nothing is earned or lost.
            var walked = Walked(id);
            if (walked) card = card with { Xp = 0 };
            var debrief = new Debrief(card, exercise.RootCause, exercise.LearningObjectives, exercise.Skills) 
            { Takeaways = exercise.Takeaways, Approaches = exercise.Approaches };
            store.SaveAttempt(attempt = attempt with
            {
                Status = walked ? "walked" : "completed", EndedAt = DateTimeOffset.UtcNow, Explanation = text,
                Score = walked ? null : card.Score, Resolved = !walked && card.Resolved, Xp = card.Xp, NeedsRestore = attempt.LabId is not null && attempt.Box.Length == 0,
                ResultJson = JsonSerializer.Serialize(debrief, AppJson.Default.Debrief),
            });
            var required = card.Checks.Where(c => !c.Collateral).ToArray();
            store.AddEvent(id, "Submitted for checking", $"{required.Count(c => c.Passed)} of {required.Length} conditions met. " +
                (walked ? "Walked through, so it counts as practice." : $"Score {card.Score}, {card.Xp} XP."));
            if (attempt.Box.Length > 0) await DiscardBoxAsync(attempt);
            // Closed with the cause still there: what only looked fixed comes back.
            if (!card.Resolved && !walked)
            {
                await ReadRackAsync(attempt);
                await ReturnAsync(attempt);
            }
            return Get(id);
        }
        finally { gate.Release(); }
    }

    public async Task<AttemptView> AbandonAsync(string id)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.Status is not ("active" or "paused")) throw new LabException("This attempt is no longer active.", 409);
            _simulated.TryRemove(id, out _);
            cases?.Delete(id);
            store.DeleteSim(id);
            if (Consequences.ServerOf(attempt.ExerciseId) is { } left && store.FindRack(left)?.Attempt == id) store.DeleteRack(left);
            // A paused problem is not on the VM, so there is nothing to restore for it.
            store.SaveAttempt(attempt = attempt with { Status = "abandoned", EndedAt = DateTimeOffset.UtcNow, NeedsRestore = attempt.LabId is not null && attempt.Box.Length == 0 && attempt.Status == "active" });
            store.AddEvent(id, "Gave up", "The attempt ended. It does not change your skills or XP.");
            if (attempt.Box.Length > 0) await DiscardBoxAsync(attempt);
            return View(attempt);
        }
        finally { gate.Release(); }
    }
}
