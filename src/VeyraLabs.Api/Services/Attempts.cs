using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Simulated;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

public sealed record ExerciseSummary(string Id, string Title, string Category, int Difficulty, int EstimatedMinutes, string Ticket,
    string[] Prerequisites, int Attempts, bool Solved, int? BestScore);

public sealed record HintView(int Level, string Text, DateTimeOffset RequestedAt);

/// <summary>Shown only after submission, because objectives and checks would give the cause away.</summary>
public sealed record Debrief(ScoreCard Card, string RootCause, string[] LearningObjectives, string[] Skills);

public sealed record AttemptView(string Id, string ExerciseId, string Title, int Difficulty, string Ticket, int Seed,
    string Environment, string? LabId, string Status, DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string Hypothesis,
    string Explanation, HintView[] Hints, int HintCount, bool EnvironmentAvailable, bool NeedsRestore, Debrief? Debrief, Review? Review, TutorMessage[] Tutor, string Failure);

/// <summary>The lifecycle of one exercise attempt: prepare, investigate, hint, submit, restore.</summary>
public sealed class AttemptService(Store store, ExerciseLibrary library, VmwareLabs vmware)
{
    public const int MinimumHypothesis = 20;
    public const int MinimumExplanation = 20;

    private readonly ConcurrentDictionary<string, SimulatedLab> _simulated = new();
    // One state change at a time: preparation and restore must never overlap on a VM.
    private readonly SemaphoreSlim _gate = new(1, 1);

    /// <summary>Simulated machines live in memory, so their open attempts cannot survive a restart.</summary>
    public void CloseOrphans()
    {
        foreach (var attempt in store.Attempts())
        {
            if (attempt.LabId is null && attempt.Status is "active" or "preparing")
                store.SaveAttempt(attempt with { Status = "abandoned", EndedAt = DateTimeOffset.UtcNow });
            else if (attempt.Status == "preparing")
                store.SaveAttempt(attempt with { Status = "failed", EndedAt = DateTimeOffset.UtcNow, NeedsRestore = true,
                    Failure = "VeyraLabs closed while it was setting up the exercise. Restore the VM before using it." });
        }
    }

    public ExerciseSummary[] Exercises()
    {
        var attempts = store.Attempts().Where(a => a.Status == "completed").ToLookup(a => a.ExerciseId);
        // The ticket is previewed with the first variable values; each attempt gets its own.
        return library.All.Select(d => ExerciseLibrary.Instantiate(d, 0)).Select(d => new ExerciseSummary(d.Id, d.Title, d.Category,
            d.Difficulty, d.EstimatedMinutes, d.Ticket, d.Prerequisites, attempts[d.Id].Count(), attempts[d.Id].Any(a => a.Resolved),
            attempts[d.Id].Max(a => a.Score))).ToArray();
    }

    public async Task<AttemptView> StartAsync(string exerciseId, string? labId, int? seed, bool confirmed)
    {
        var definition = library.Find(exerciseId) ?? throw new LabException("Unknown exercise.", 404);
        var chosen = seed ?? Random.Shared.Next(1, 1_000_000);
        var exercise = ExerciseLibrary.Instantiate(definition, chosen);
        var attempt = new AttemptRecord
        {
            Id = Guid.NewGuid().ToString("n"), ExerciseId = definition.Id, ExerciseVersion = definition.Version, Seed = chosen,
            LabId = labId, Status = "preparing", StartedAt = DateTimeOffset.UtcNow,
        };

        await _gate.WaitAsync();
        try
        {
            if (labId is null)
            {
                var sim = new SimulatedLab();
                foreach (var step in exercise.Operations) sim.Machine.Apply(step);
                await RequireProblemAsync(sim, exercise);
                _simulated[attempt.Id] = sim;
                attempt = attempt with { Status = "active" };
                store.SaveAttempt(attempt);
                return View(attempt);
            }

            var lab = FindLab(labId);
            if (!confirmed) throw new LabException("Changing a real VM needs your explicit approval.");
            if (store.Attempts().Any(a => a.LabId == labId && (a.Status == "active" || a.NeedsRestore)))
                throw new LabException("This VM still holds an earlier exercise. Restore it first (see History).", 409);

            store.SaveAttempt(attempt);
            var changed = false;
            try
            {
                // Deliberately not cancellable: abandoning half-way would leave the VM in an unknown state.
                await vmware.PrepareAsync(lab, exercise, confirmed, CancellationToken.None, () => changed = true);
                await RequireProblemAsync(new VmwareLab(vmware, lab), exercise);
            }
            catch (Exception e)
            {
                var reason = changed ? $"{e.Message} The VM may be partly changed: restore it from History." : $"{e.Message} Nothing on the VM was changed.";
                store.SaveAttempt(attempt with { Status = "failed", EndedAt = DateTimeOffset.UtcNow, NeedsRestore = changed, Failure = reason });
                throw new LabException(reason, 502);
            }
            attempt = attempt with { Status = "active", StartedAt = DateTimeOffset.UtcNow };
            store.SaveAttempt(attempt);
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    private static async Task RequireProblemAsync(ILab lab, ExerciseDefinition exercise)
    {
        var outcomes = await RunChecksAsync(lab, exercise);
        if (outcomes.Where(c => !c.Collateral).All(c => c.Passed))
            throw new LabException("The fault did not take effect, so there is nothing to solve.");
    }

    private static async Task<CheckOutcome[]> RunChecksAsync(ILab lab, ExerciseDefinition exercise)
    {
        var probes = exercise.Checks.Select(CheckCatalog.Probe).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        return exercise.Checks.Select((check, i) => new CheckOutcome(check.Id, check.Label, probes[i].Passes(outputs[i]), check.Collateral)).ToArray();
    }

    public AttemptView Get(string id) => View(Find(id));

    public AttemptView[] History() => store.Attempts().AsEnumerable().Reverse().Select(View).ToArray();

    public AttemptView SetHypothesis(string id, string text)
    {
        var attempt = Active(id);
        var hypothesis = (text ?? "").Trim();
        if (hypothesis.Length is < MinimumHypothesis or > 4000)
            throw new LabException($"Describe what you suspect and why, in at least {MinimumHypothesis} characters.");
        store.SaveAttempt(attempt = attempt with { Hypothesis = hypothesis });
        return View(attempt);
    }

    public AttemptView RequestHint(string id)
    {
        var attempt = Active(id);
        if (attempt.Hypothesis.Length == 0) throw new LabException("Write down your hypothesis before asking for a hint.", 409);
        var ladder = library.Find(attempt.ExerciseId)!.Hints.Length;
        if (attempt.Hints >= ladder) throw new LabException("There are no more hints for this exercise.", 409);
        store.SaveHint(new HintRecord(id, attempt.Hints + 1, DateTimeOffset.UtcNow));
        store.SaveAttempt(attempt = attempt with { Hints = store.Hints(id).Count });
        return View(attempt);
    }

    public async Task<AttemptView> SubmitAsync(string id, string explanation)
    {
        var text = (explanation ?? "").Trim();
        if (text.Length is < MinimumExplanation or > 8000)
            throw new LabException($"Explain the cause and your fix in at least {MinimumExplanation} characters.");
        await _gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            var definition = library.Find(attempt.ExerciseId)!;
            var exercise = ExerciseLibrary.Instantiate(definition, attempt.Seed);
            var outcomes = await RunChecksAsync(Environment(attempt), exercise);
            var solvedBefore = store.Attempts().Any(a => a.ExerciseId == attempt.ExerciseId && a.Resolved);
            var card = Scoring.Score(exercise.Difficulty, outcomes, attempt.Hints, solvedBefore);
            var debrief = new Debrief(card, exercise.RootCause, exercise.LearningObjectives, exercise.Skills);
            store.SaveAttempt(attempt = attempt with
            {
                Status = "completed", EndedAt = DateTimeOffset.UtcNow, Explanation = text, Score = card.Score, Resolved = card.Resolved,
                Xp = card.Xp, NeedsRestore = attempt.LabId is not null,
                ResultJson = JsonSerializer.Serialize(debrief, AppJson.Default.Debrief),
            });
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> AbandonAsync(string id)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            _simulated.TryRemove(id, out _);
            store.SaveAttempt(attempt = attempt with { Status = "abandoned", EndedAt = DateTimeOffset.UtcNow, NeedsRestore = attempt.LabId is not null });
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> RestoreAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is null) throw new LabException("A simulated environment needs no restore.");
            if (!attempt.NeedsRestore && attempt.Status != "active") throw new LabException("This attempt has already been restored.", 409);
            await vmware.RestoreAsync(FindLab(attempt.LabId), confirmed, CancellationToken.None);
            // The revert undoes every exercise on this VM.
            foreach (var other in store.Attempts().Where(a => a.LabId == attempt.LabId && (a.NeedsRestore || a.Status == "active")))
                store.SaveAttempt(other with
                {
                    NeedsRestore = false,
                    Status = other.Status == "active" ? "abandoned" : other.Status,
                    EndedAt = other.EndedAt ?? DateTimeOffset.UtcNow,
                });
            return Get(id);
        }
        finally { _gate.Release(); }
    }

    /// <summary>The environment a terminal or check may use. The client supplies only an attempt id, never a host.</summary>
    public ILab Environment(AttemptRecord attempt)
    {
        if (attempt.LabId is null)
            return _simulated.GetValueOrDefault(attempt.Id) ?? throw new LabException("This simulated environment has ended. Start a new attempt.", 410);
        return new VmwareLab(vmware, FindLab(attempt.LabId));
    }

    public ILab Terminal(string attemptId)
    {
        var attempt = Find(attemptId);
        return Available(attempt) ? Environment(attempt) : throw new LabException("This attempt has no open environment.", 409);
    }

    private bool Available(AttemptRecord a) => a.LabId is null
        ? _simulated.ContainsKey(a.Id) && a.Status is "active" or "completed"
        : a.Status == "active" || (a.Status == "completed" && a.NeedsRestore);

    private AttemptRecord Find(string id) => store.FindAttempt(id) ?? throw new LabException("Unknown attempt.", 404);

    private AttemptRecord Active(string id)
    {
        var attempt = Find(id);
        return attempt.Status == "active" ? attempt : throw new LabException("This attempt is no longer active.", 409);
    }

    private LabRecord FindLab(string id) => store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("That lab VM is no longer registered.", 404);

    private AttemptView View(AttemptRecord a)
    {
        var definition = library.Find(a.ExerciseId);
        var exercise = definition is null ? null : ExerciseLibrary.Instantiate(definition, a.Seed);
        var hints = store.Hints(a.Id).Select(h => new HintView(h.Level, exercise?.Hints.ElementAtOrDefault(h.Level - 1) ?? "", h.RequestedAt)).ToArray();
        var lab = a.LabId is null ? null : store.Labs().FirstOrDefault(l => l.Id == a.LabId);
        return new AttemptView(a.Id, a.ExerciseId, exercise?.Title ?? a.ExerciseId, exercise?.Difficulty ?? 1, exercise?.Ticket ?? "", a.Seed,
            a.LabId is null ? "Simulated" : lab?.Name ?? "Removed VM", a.LabId, a.Status, a.StartedAt, a.EndedAt, a.Hypothesis, a.Explanation,
            hints, exercise?.Hints.Length ?? 0, Available(a), a.NeedsRestore,
            a.ResultJson.Length == 0 ? null : JsonSerializer.Deserialize(a.ResultJson, AppJson.Default.Debrief), store.FindReview(a.Id), store.TutorMessages(a.Id), a.Failure);
    }
}
