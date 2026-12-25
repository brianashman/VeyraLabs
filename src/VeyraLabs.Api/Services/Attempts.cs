using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

public sealed record ExerciseSummary(string Id, string Title, string Category, int Difficulty, int EstimatedMinutes, string Ticket,
    string[] Prerequisites, int Attempts, bool Solved, int? BestScore, bool Custom, string[] Tools, string[] Skills, bool Simulated);

public sealed record HintView(int Level, string Text, DateTimeOffset RequestedAt);

/// <summary>Shown only after submission, because objectives and checks would give the cause away.</summary>
public sealed record Debrief(ScoreCard Card, string RootCause, string[] LearningObjectives, string[] Skills,
    QuestionResult[]? Questions = null)
{
    public string[] Takeaways { get; init; } = [];
    public Approach[] Approaches { get; init; } = [];
}

/// <summary>What a project asks for. Requirements are the checks, so they are known from the start.</summary>
public sealed record ProjectBrief(string[] Deliverables, string[] Constraints, string[] Requirements);

public sealed record ProjectSummary(string Id, string Title, string Category, int Difficulty, int EstimatedMinutes, string Brief,
    string[] Prerequisites, int Requirements, string[] Skills, int Attempts, bool Completed, int? BestScore, string? OpenAttemptId, bool Custom, bool WholeVm);

public sealed record AttemptView(string Id, string ExerciseId, string Title, int Difficulty, string Ticket, int Seed,
    string Environment, string? LabId, string Status, DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string Hypothesis,
    string Explanation, HintView[] Hints, int HintCount, bool EnvironmentAvailable, bool NeedsRestore, Debrief? Debrief, Review? Review, TutorMessage[] Tutor, string Failure, DateTimeOffset? SavedAt,
    AttemptEvent[] Events, SkillChange[] SkillChanges, bool Boxed, bool Investigation = false)
{
    public ProjectBrief? Project { get; init; }
    public bool WritingOptional { get; init; }
    /// <summary>The system this problem's skills count under, when it is not the one chosen.</summary>
    public string? CountedUnder { get; init; }
}

/// <summary>Whether a simulated server does what its ticket asks right now. No labels, which would give the cause away.</summary>
public sealed record ServerHealth(string Status, bool Healthy, string Ticket = "", bool Off = false, string[]? Broke = null);
public sealed record PowerRequest(bool On);
public sealed record ScreenText(string Command, string Output);

/// <summary>The lifecycle of one exercise attempt: prepare, investigate, hint, submit, restore.</summary>
public sealed partial class AttemptService(Store store, ExerciseLibrary library, VmwareLabs vmware, CaseStore? cases = null)
{
    public const int MinimumHypothesis = 20;
    public const int MinimumExplanation = 20;

    private readonly ConcurrentDictionary<string, SimulatedLab> _simulated = new();
    // One state change at a time: preparation and restore must never overlap on a VM.
    // One change at a time: one queue for work on real VMs, which can take minutes, and one for simulated servers, so
    // that they never wait for it.
    private readonly SemaphoreSlim _gate = new(1, 1), _simulatedGate = new(1, 1);
    private SemaphoreSlim Gate(string? labId) => labId is null ? _simulatedGate : _gate;
    private SemaphoreSlim GateOf(string attemptId) => Gate(store.FindAttempt(attemptId)?.LabId);

    /// <summary>Simulated machines live in memory, so their open attempts cannot survive a restart.</summary>
    public void CloseOrphans()
    {
        // Writing once for every finished attempt made a long history slow to start.
        var saved = store.SimIds();
        foreach (var attempt in store.Attempts())
        {
            // A simulated problem with a saved machine carries on; finished machines are dropped.
            // Investigations are files on disk, so they survive a restart.
            if (InvestigationKind.Find(attempt.ExerciseId) is not null) continue;
            if (attempt.LabId is null && attempt.Status == "active" && store.FindSim(attempt.Id) is not null) continue;
            if (attempt.LabId is null && saved.Contains(attempt.Id)) store.DeleteSim(attempt.Id);

            if (attempt.LabId is null && attempt.Status is "active" or "preparing")
                {
                store.SaveAttempt(attempt with { Status = "abandoned", EndedAt = DateTimeOffset.UtcNow });
                store.AddEvent(attempt.Id, "Closed", "Veyra Labs restarted and this simulated server could not be kept.");
            }
            else if (attempt.Status == "preparing")
                store.SaveAttempt(attempt with { Status = "failed", EndedAt = DateTimeOffset.UtcNow,
                    NeedsRestore = attempt.Box.Length == 0,
                    Failure = attempt.Box.Length == 0 ? "Veyra Labs closed while it was setting up the exercise. Restore the VM before using it."
                        : "Veyra Labs closed while it was setting up the exercise. The VM itself was not changed." });
        }
    }

    /// <summary>Drops the simulated machines of attempts whose stored data is being deleted.</summary>
    public void Forget(IEnumerable<string> ids)
    {
        foreach (var id in ids) _simulated.TryRemove(id, out _);
    }

    public ExerciseSummary[] Exercises()
    {
        var attempts = store.Attempts().Where(a => a.Status == "completed").ToLookup(a => a.ExerciseId);
        // The ticket is previewed with the first variable values; each attempt gets its own.
        return library.All.Select(d => ExerciseLibrary.Instantiate(d, 0)).Select(d => new ExerciseSummary(d.Id, d.Title, d.Category,
            d.Difficulty, d.EstimatedMinutes, d.Ticket, d.Prerequisites, attempts[d.Id].Count(), attempts[d.Id].Any(a => a.Resolved),
            attempts[d.Id].Max(a => a.Score), library.IsCustom(d.Id), Families.Tools(d), Families.Skills(d), d.Simulated)).ToArray();
    }

    public ProjectSummary[] Projects()
    {
        var attempts = store.Attempts().ToLookup(a => a.ExerciseId);
        return library.Projects.Select(d => ExerciseLibrary.Instantiate(d, 0)).Select(d =>
        {
            var done = attempts[d.Id].Where(a => a.Status == "completed").ToArray();
            return new ProjectSummary(d.Id, d.Title, d.Category, d.Difficulty, d.EstimatedMinutes, d.Ticket, d.Prerequisites,
                d.Checks.Length, d.Skills, done.Length, done.Any(a => a.Resolved), done.Max(a => a.Score),
                attempts[d.Id].LastOrDefault(a => a.Status == "active")?.Id, library.IsCustom(d.Id), d.WholeVm);
        }).ToArray();
    }

    /// <summary>Runs a project's checks without submitting, so the learner can see what is left to build.</summary>
    public async Task<CheckOutcome[]> CheckProgressAsync(string id)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
            if (!exercise.Project) throw new LabException("A problem is checked when you submit it.", 409);
            RequirePower(attempt);
            var outcomes = await Recording(id, "Checking the work failed", () => RunChecksAsync(Environment(attempt), exercise));
            store.AddEvent(id, "Checked progress", $"{outcomes.Count(c => c.Passed)} of {outcomes.Length} requirements met.");
            return outcomes;
        }
        finally { gate.Release(); }
    }

    /// <summary>Whether the app played this attempt's solution for the learner, in part or in full.</summary>
    public bool Walked(string id) => store.Events(id).Any(e => e.Action == Walkthroughs.Started);

    public AttemptView Get(string id)
    {
        var view = View(Find(id));
        if (view.Debrief is null) return view;
        var os = SystemOf(view.ExerciseId);
        return view with
        {
            SkillChanges = Scoring.SkillChanges(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns(), os).GetValueOrDefault(id) ?? [],
            CountedUnder = os == library.Os ? null : OperatingSystems.Get(os).Name,
        };
    }

    // An investigation or a shift counts under every system, so it is read under the chosen one.
    private string SystemOf(string exerciseId) => library.Find(exerciseId)?.Os ?? library.Os;

    public AttemptView[] History()
    {
        var attempts = store.Attempts();
        var (answers, lessons) = (store.QuestionAnswers(), store.LessonRuns());
        var changes = attempts.Select(a => SystemOf(a.ExerciseId)).Distinct()
            .ToDictionary(os => os, os => Scoring.SkillChanges(attempts, library, answers, lessons, os));
        var rows = AllRows();
        return attempts.AsEnumerable().Reverse().Select(a => View(a, rows) with { SkillChanges = changes[SystemOf(a.ExerciseId)].GetValueOrDefault(a.Id) ?? [] }).ToArray();
    }

    /// <summary>What a view of an attempt reads besides the attempt itself: for one attempt, or loaded once for all of them.</summary>
    private sealed record Rows(Func<string, IEnumerable<HintRecord>> Hints, Func<string, Review?> Review,
        Func<string, TutorMessage[]> Tutor, Func<string, AttemptEvent[]> Events, Func<string, bool> HasSim, Func<IReadOnlyList<LabRecord>> Labs);

    private Rows OneRow() => new(store.Hints, store.FindReview, store.TutorMessages, store.Events, id => store.FindSim(id) is not null, () => store.Labs());

    private Rows AllRows()
    {
        var (hints, events, tutor, reviews, sims) = (store.AllHints(), store.AllEvents(), store.AllTutorMessages(), store.AllReviews(), store.SimIds());
        var labs = store.Labs().ToArray();
        return new(id => hints[id], id => reviews.GetValueOrDefault(id), id => [.. tutor[id]], id => [.. events[id]], sims.Contains, () => labs);
    }

    public AttemptView SetHypothesis(string id, string text)
    {
        var attempt = Active(id);
        var hypothesis = (text ?? "").Trim();
        if (hypothesis.Length is < MinimumHypothesis or > 4000)
            throw new LabException($"Describe what you suspect and why, in at least {MinimumHypothesis} characters.");
        if (!store.SaveHypothesis(id, hypothesis)) throw Ended();
        store.AddEvent(id, "Wrote a hypothesis", hypothesis);
        return View(Find(id));
    }

    public AttemptView RequestHint(string id)
    {
        var attempt = Active(id);
        if (attempt.Hypothesis.Length == 0 && !attempt.WritingOptional) throw new LabException("Write down your hypothesis before asking for a hint.", 409);
        var ladder = Exercise(attempt).Hints.Length;
        if (attempt.Hints >= ladder) throw new LabException("There are no more hints for this exercise.", 409);
        store.SaveHint(new HintRecord(id, attempt.Hints + 1, DateTimeOffset.UtcNow));
        if (!store.CountHints(id)) throw Ended();
        attempt = Find(id);
        store.AddEvent(id, $"Asked for hint {attempt.Hints}", $"{Scoring.HintPenalty} points off the score.");
        return View(attempt);
    }

    /// <summary>The environment a terminal or check may use. The client supplies only an attempt id, never a host.</summary>
    public ILab Environment(AttemptRecord attempt)
    {
        if (attempt.LabId is null)
            return Simulated(attempt.Id) ?? throw new LabException("This simulated environment has ended. Start a new attempt.", 410);
        var lab = FindLab(attempt.LabId);
        return attempt.Box.Length > 0 ? new BoxLab(vmware, lab, attempt.Box) : new VmwareLab(vmware, lab);
    }

    private SimulatedLab? Simulated(string id)
    {
        if (_simulated.TryGetValue(id, out var running)) return running;
        if (store.FindSim(id) is not { } state) return null;
        var sim = new SimulatedLab();
        sim.Machine.Import(state);
        return Track(id, sim);
    }

    private SimulatedLab Track(string id, SimulatedLab sim)
    {
        var tracked = _simulated.GetOrAdd(id, sim);
        tracked.Changed = () => store.SaveSim(id, tracked.Machine.Export());
        return tracked;
    }

    public ILab Terminal(string attemptId)
    {
        var attempt = Find(attemptId);
        RequirePower(attempt);
        return Available(attempt) ? Environment(attempt) : throw new LabException("This attempt has no open environment.", 409);
    }

    private bool Available(AttemptRecord a, Rows? rows = null) => a.LabId is null
        ? a.Status is "active" or "completed" or "walked" && (_simulated.ContainsKey(a.Id) || (rows?.HasSim(a.Id) ?? store.FindSim(a.Id) is not null))
        : a.Status == "active" || (a.Status == "completed" && a.NeedsRestore);

    public AttemptRecord Find(string id) => store.FindAttempt(id) ?? throw new LabException("Unknown attempt.", 404);

    private AttemptRecord Active(string id)
    {
        var attempt = Find(id);
        return attempt.Status == "active" ? attempt : throw Ended();
    }

    private static LabException Ended() => new("This attempt is no longer active.", 409);

    public ExerciseDefinition Exercise(AttemptRecord a) => library.Find(a.ExerciseId)
        ?? throw new LabException("This attempt has no server to work on.", 409);

    private LabRecord FindLab(string id) => store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("That lab VM is no longer registered.", 404);
}
