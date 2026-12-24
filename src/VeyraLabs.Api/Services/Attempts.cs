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
}

/// <summary>Whether a simulated server does what its ticket asks right now. No labels, which would give the cause away.</summary>
public sealed record ServerHealth(string Status, bool Healthy, string Ticket = "", bool Off = false, string[]? Broke = null);
public sealed record PowerRequest(bool On);
public sealed record ScreenText(string Command, string Output);

/// <summary>The lifecycle of one exercise attempt: prepare, investigate, hint, submit, restore.</summary>
public sealed class AttemptService(Store store, ExerciseLibrary library, VmwareLabs vmware, CaseStore? cases = null)
{
    public const int MinimumHypothesis = 20;
    public const int MinimumExplanation = 20;

    private readonly ConcurrentDictionary<string, SimulatedLab> _simulated = new();
    // One state change at a time: preparation and restore must never overlap on a VM.
    private readonly SemaphoreSlim _gate = new(1, 1);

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
        await _gate.WaitAsync();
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
        finally { _gate.Release(); }
    }

    /// <summary>
    /// For the night office, whose racks show whether their servers work. Only a simulated server is read; its checks run on
    /// a copy of it, so looking changes nothing. Only the ones that must be solved are run, as when the fault is first set up.
    /// </summary>
    public async Task<ServerHealth> HealthAsync(string id)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is not null) throw new LabException("Only a simulated server can be watched this way.", 409);
            return await ReadRackAsync(attempt);
        }
        finally { _gate.Release(); }
    }

    private async Task<ServerHealth> ReadRackAsync(AttemptRecord attempt)
    {
        var on = store.Consequences();
        // A finished server can still be typed on, so with consequences it is still watched.
        var watched = attempt.Status == "active" || on && attempt.Status == "completed" && Simulated(attempt.Id) is not null;
        if (!watched) return new(attempt.Status, attempt.Resolved);
        var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
        var sim = (SimulatedLab)Environment(attempt);
        var server = on ? Consequences.ServerOf(exercise.Id) : null;
        var required = exercise with { Checks = exercise.Checks.Where(c => !c.Collateral).ToArray() };
        if (server is null)
        {
            sim.Machine.CutOffFrom = null;
            var fixedNow = (await RunChecksAsync(sim, required)).All(c => c.Passed);
            return new(attempt.Status, fixedNow, Broke: fixedNow ? await BrokeAsync(sim, exercise) : null);
        }

        var rack = Rack(server, attempt.Id);
        if (rack.Off) return new(attempt.Status, false, $"{server} is switched off. Please turn it back on.", true);
        var needs = Consequences.Needs(server) is { } other && IsDown(other) ? other : null;
        sim.Machine.CutOffFrom = needs;

        var full = (await RunChecksAsync(sim, required)).All(c => c.Passed);
        var seen = exercise with { Checks = Consequences.Seen(exercise) };
        var running = seen.Checks.Length == 0 || (await RunChecksAsync(sim, seen)).All(c => c.Passed);
        var up = needs is null && (full ? running || !rack.Ran : running && !rack.Returned && await BreaksAtStartAsync(seen));

        var next = rack with { Quiet = up && !full, Ran = rack.Ran || running && seen.Checks.Length > 0 };
        if (up) next = next with { WasUp = true, Ticket = "" };
        else if (rack.WasUp && rack.Ticket.Length == 0 && needs is null) next = next with { Ticket = $"{server} is down. Please get it back." };
        if (next != rack) store.SaveRack(server, next);
        return new(attempt.Status, up, !up && needs is not null ? $"{server} cannot reach {needs}." : next.Ticket,
            Broke: full && needs is null ? await BrokeAsync(sim, exercise) : null);
    }

    // What should have stayed true and has not, such as a service that was stopped to get the rest to pass. Only asked
    // once the fault itself is fixed: before that, the fault can be the reason one of these fails.
    private static async Task<string[]?> BrokeAsync(SimulatedLab sim, ExerciseDefinition exercise)
    {
        var rest = exercise with { Checks = exercise.Checks.Where(c => c.Collateral).ToArray() };
        if (rest.Checks.Length == 0) return null;
        var lost = (await RunChecksAsync(sim, rest)).Where(c => !c.Passed).Select(c => c.Label).ToArray();
        return lost.Length == 0 ? null : lost;
    }

    // Where the fault shows nothing until a restart, the rack must not start out green.
    private static async Task<bool> BreaksAtStartAsync(ExerciseDefinition seen)
    {
        if (seen.Checks.Length == 0) return false;
        var fresh = new SimulatedLab();
        foreach (var step in seen.Operations) fresh.Machine.Apply(step);
        return !(await RunChecksAsync(fresh, seen)).All(c => c.Passed);
    }

    private RackState Rack(string server, string attemptId) =>
        store.FindRack(server) is { } saved && saved.Attempt == attemptId ? saved : new() { Attempt = attemptId };

    private bool IsDown(string server) => store.FindRack(server) is { } rack && (rack.Off || rack.Ticket.Length > 0)
        && store.FindAttempt(rack.Attempt) is { Status: "active" or "completed" } && store.FindSim(rack.Attempt) is not null;

    /// <summary>The office's power button. Turning a server back on is a restart, so what was not made to last is gone.</summary>
    public async Task<ServerHealth> PowerAsync(string id, bool on)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            var server = Consequences.ServerOf(attempt.ExerciseId);
            if (attempt.LabId is not null || server is null || !store.Consequences() || Simulated(id) is not { } sim)
                throw new LabException("This server has no power button.", 409);
            var rack = Rack(server, id);
            if (!on)
            {
                if (!rack.WasUp || rack.Ticket.Length > 0) throw new LabException($"{server} is already in trouble. Leave it running.", 409);
                store.SaveRack(server, rack with { Off = true, Ticket = $"{server} is switched off. Please turn it back on." });
                store.AddEvent(id, "Switched off", $"{server} lost its power in the night office.");
            }
            else if (rack.Off)
            {
                var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
                await RestartAsync(sim, exercise, server, rack with { Off = false, Ticket = "" });
                store.AddEvent(id, "Switched on", $"{server} started again.");
            }
            return await ReadRackAsync(attempt);
        }
        finally { _gate.Release(); }
    }

    /// <summary>The learner has walked away from a server. If its fix would not last, this is when it comes undone.</summary>
    public async Task<ServerHealth> LeaveAsync(string id)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            await ReturnAsync(attempt);
            return await ReadRackAsync(attempt);
        }
        finally { _gate.Release(); }
    }

    private async Task ReturnAsync(AttemptRecord attempt)
    {
        var server = Consequences.ServerOf(attempt.ExerciseId);
        if (attempt.LabId is not null || server is null || !store.Consequences() || Simulated(attempt.Id) is not { } sim) return;
        var rack = Rack(server, attempt.Id);
        if (!rack.Quiet || rack.Off || rack.Returned) return;
        var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
        await RestartAsync(sim, exercise, server, rack with { Ticket = $"{server} is down again." });
        store.AddEvent(attempt.Id, "Came back", $"{server} is down again.");
    }

    private async Task RestartAsync(SimulatedLab sim, ExerciseDefinition exercise, string server, RackState rack)
    {
        sim.Machine.CutOffFrom = null;
        var outcomes = await RunChecksAsync(sim, exercise);
        var lost = outcomes.Where(o => !o.Passed && !o.Collateral).Any();
        Consequences.Restart(sim.Machine, exercise, outcomes);
        sim.Changed?.Invoke();
        store.SaveRack(server, rack with
        {
            Quiet = false, Returned = rack.Returned || lost,
            Kept = lost ? [.. rack.Kept.Union(outcomes.Where(o => o.Passed).Select(o => o.Id))] : rack.Kept,
        });
    }

    private void RequirePower(AttemptRecord attempt)
    {
        if (attempt.LabId is null && store.Consequences() && Consequences.ServerOf(attempt.ExerciseId) is { } server && Rack(server, attempt.Id).Off)
            throw new LabException($"{server} is switched off. Turn it back on in the night office first.", 409);
    }

    /// <summary>
    /// What a screen in the night office shows about a server: one fixed command for each view, run on a copy of the
    /// simulated server, so the text is what its terminal would print.
    /// </summary>
    public async Task<ScreenText> LookAsync(string id, string view, string unit)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is not null) throw new LabException("Only a simulated server can be read this way.", 409);
            RequirePower(attempt);
            if (unit.Length > 64 || !unit.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '.')) throw new LabException("Not a service name.", 400);
            var command = view switch
            {
                // A rack with no one service of its own is looked at as a whole.
                "status" => unit.Length == 0 ? "systemctl list-units --failed --no-pager" : $"systemctl status {unit} --no-pager",
                "services" => "systemctl list-units --type=service --no-pager",
                "logs" => unit.Length == 0 ? "journalctl -n 60 --no-pager" : $"journalctl -u {unit} -n 60 --no-pager",
                "disk" => "df -h",
                "ports" => "ss -ltnp",
                _ => throw new LabException("Unknown view.", 404),
            };
            var output = await Environment(attempt).RunChecksAsync([$"{command} 2>&1"], CancellationToken.None);
            return new($"$ {command}", output[0]);
        }
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> StartAsync(string exerciseId, string? labId, int? seed, bool confirmed)
    {
        var definition = library.Find(exerciseId) ?? throw new LabException("Unknown exercise.", 404);
        var chosen = seed ?? Random.Shared.Next(1, 1_000_000);
        var exercise = ExerciseLibrary.Instantiate(definition, chosen);
        var attempt = new AttemptRecord
        {
            Id = Guid.NewGuid().ToString("n"), ExerciseId = definition.Id, ExerciseVersion = definition.Version, Seed = chosen,
            LabId = labId, Status = "preparing", StartedAt = DateTimeOffset.UtcNow, WritingOptional = store.WritingOptional(),
        };

        await _gate.WaitAsync();
        try
        {
            if (labId is null)
            {
                if (!OperatingSystems.Get(exercise.Os).Simulated && !definition.Simulated)
                    throw new LabException($"{OperatingSystems.Get(exercise.Os).Name} problems need a real VM.", 409);
                var sim = new SimulatedLab();
                foreach (var step in exercise.Operations) sim.Machine.Apply(step);
                await RequireProblemAsync(sim, exercise);
                attempt = attempt with { Status = "active" };
                store.SaveAttempt(attempt);
                Track(attempt.Id, sim);
                store.SaveSim(attempt.Id, sim.Machine.Export());
                store.AddEvent(attempt.Id, "Started", "A simulated server was set up with the fault.");
                return View(attempt);
            }

            var lab = FindLab(labId);
            if (!confirmed) throw new LabException("Changing a real VM needs your explicit approval.");
            if (lab.Os != exercise.Os)
                throw new LabException($"This problem is for {OperatingSystems.Get(exercise.Os).Name}, and {lab.Name} runs {OperatingSystems.Get(lab.Os).Name}.", 409);
            await vmware.StartIfOffAsync(lab, CancellationToken.None);
            if (!definition.WholeVm && await vmware.SupportsBoxesAsync(lab, CancellationToken.None))
                return await StartBoxedAsync(attempt with { Box = VmwareLabs.BoxName(attempt.Id) }, lab, exercise);
            // A project is built in a container, unless it is about the machine itself: Windows has no containers.
            if (definition.Project && !definition.WholeVm)
                throw new LabException("Projects on a VM need containers. Add the systemd-container package inside the VM, or use the simulated server.", 409);
            if (store.Attempts().Any(a => a.LabId == labId && a.Box.Length == 0 && (a.Status == "active" || a.NeedsRestore)))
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
                store.AddEvent(attempt.Id, "Setup failed", reason, failed: true);
                throw new LabException(reason, 502);
            }
            attempt = attempt with { Status = "active", StartedAt = DateTimeOffset.UtcNow };
            store.SaveAttempt(attempt);
            store.AddEvent(attempt.Id, "Started", $"{lab.Name} was set up with the fault, and checks confirmed it.");
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    // A box is new for every problem, so nothing needs restoring if this fails.
    private async Task<AttemptView> StartBoxedAsync(AttemptRecord attempt, LabRecord lab, ExerciseDefinition exercise)
    {
        store.SaveAttempt(attempt);
        try { await DeployBoxAsync(lab, attempt.Box, exercise); }
        catch (Exception e)
        {
            var reason = $"{e.Message} The VM itself was not changed.";
            store.SaveAttempt(attempt with { Status = "failed", EndedAt = DateTimeOffset.UtcNow, Failure = reason });
            store.AddEvent(attempt.Id, "Setup failed", reason, failed: true);
            await DiscardBoxAsync(attempt);
            throw new LabException(reason, 502);
        }
        store.SaveAttempt(attempt = attempt with { Status = "active", StartedAt = DateTimeOffset.UtcNow });
        store.AddEvent(attempt.Id, "Started", $"A container on {lab.Name} was set up with the fault, and checks confirmed it.");
        return View(attempt);
    }

    private async Task DeployBoxAsync(LabRecord lab, string box, ExerciseDefinition exercise)
    {
        await vmware.DeployBoxAsync(lab, box, exercise, CancellationToken.None);
        await RequireProblemAsync(new BoxLab(vmware, lab, box), exercise);
    }

    /// <summary>Frees a finished problem's container. A VM that cannot be reached must not stop the problem ending.</summary>
    private async Task DiscardBoxAsync(AttemptRecord attempt)
    {
        try { await vmware.RemoveBoxAsync(FindLab(attempt.LabId!), attempt.Box, CancellationToken.None); }
        catch (LabException e) { store.AddEvent(attempt.Id, "Container not removed", e.Message, failed: true); }
    }

    private static async Task RequireProblemAsync(ILab lab, ExerciseDefinition exercise)
    {
        // Only what must be solved is run: a side-effect check may act on the machine, such as by running a job.
        var outcomes = await RunChecksAsync(lab, exercise with { Checks = exercise.Checks.Where(c => !c.Collateral).ToArray() });
        if (outcomes.All(c => c.Passed))
            throw new LabException("The fault did not take effect, so there is nothing to solve.");
    }

    private static Task<CheckOutcome[]> RunChecksAsync(ILab lab, ExerciseDefinition exercise) =>
        LabChecks.RunAsync(lab, OperatingSystems.Get(exercise.Os).Catalog, exercise);

    /// <summary>Whether the app played this attempt's solution for the learner, in part or in full.</summary>
    public bool Walked(string id) => store.Events(id).Any(e => e.Action == Walkthroughs.Started);

    public AttemptView Get(string id)
    {
        var view = View(Find(id));
        if (view.Debrief is null) return view;
        return view with { SkillChanges = Scoring.SkillChanges(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns()).GetValueOrDefault(id) ?? [] };
    }

    public AttemptView[] History()
    {
        var attempts = store.Attempts();
        var changes = Scoring.SkillChanges(attempts, library, store.QuestionAnswers(), store.LessonRuns());
        var rows = AllRows();
        return attempts.AsEnumerable().Reverse().Select(a => View(a, rows) with { SkillChanges = changes.GetValueOrDefault(a.Id) ?? [] }).ToArray();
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
        store.SaveAttempt(attempt = attempt with { Hypothesis = hypothesis });
        store.AddEvent(id, "Wrote a hypothesis", hypothesis);
        return View(attempt);
    }

    public AttemptView RequestHint(string id)
    {
        var attempt = Active(id);
        if (attempt.Hypothesis.Length == 0 && !attempt.WritingOptional) throw new LabException("Write down your hypothesis before asking for a hint.", 409);
        var ladder = Exercise(attempt).Hints.Length;
        if (attempt.Hints >= ladder) throw new LabException("There are no more hints for this exercise.", 409);
        store.SaveHint(new HintRecord(id, attempt.Hints + 1, DateTimeOffset.UtcNow));
        store.SaveAttempt(attempt = attempt with { Hints = store.Hints(id).Count });
        store.AddEvent(id, $"Asked for hint {attempt.Hints}", $"{Scoring.HintPenalty} points off the score.");
        return View(attempt);
    }

    public async Task<AttemptView> SubmitAsync(string id, string explanation)
    {
        var text = (explanation ?? "").Trim();
        if (text.Length > 8000 || (text.Length < MinimumExplanation && !Walked(id) && !Find(id).WritingOptional))
            throw new LabException($"Explain the cause and your fix in at least {MinimumExplanation} characters.");
        await _gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
            RequirePower(attempt);
            // Another server being down is never graded.
            if (attempt.LabId is null && Environment(attempt) is SimulatedLab own) own.Machine.CutOffFrom = null;
            var outcomes = await Recording(id, "Checking the work failed", () => RunChecksAsync(Environment(attempt), exercise));
            if (Consequences.ServerOf(exercise.Id) is { } rackName && Rack(rackName, id) is { Returned: true } returned)
                outcomes = [.. outcomes.Select(o => o with { Passed = o.Passed || returned.Kept.Contains(o.Id) })];
            // A hint or hypothesis can be saved while the VM is busy, so the row is read again before it is written.
            attempt = Find(id);
            var solvedBefore = store.Attempts().Any(a => a.ExerciseId == attempt.ExerciseId && a.Resolved);
            var card = Scoring.Score(exercise.Difficulty, outcomes, attempt.Hints, solvedBefore, exercise.Project);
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
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> AbandonAsync(string id)
    {
        await _gate.WaitAsync();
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
        finally { _gate.Release(); }
    }

    /// <summary>
    /// Puts an open problem back to how it started, with its fault in place. On a real VM that means the clean
    /// baseline followed by the same preparation. Hints and the hypothesis stay, so the score cannot be reset.
    /// </summary>
    public async Task<AttemptView> ResetAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.Status is not ("active" or "paused")) throw new LabException("This attempt is no longer active.", 409);
            var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);

            if (attempt.LabId is null)
            {
                var fresh = new SimulatedLab();
                foreach (var step in exercise.Operations) fresh.Machine.Apply(step);
                var sim = Simulated(id) ?? Track(id, new SimulatedLab());
                sim.Machine.Import(fresh.Machine.Export()); // in place, so an open terminal sees the fresh machine
                if (Consequences.ServerOf(exercise.Id) is { } over) store.DeleteRack(over);
                store.SaveSim(id, sim.Machine.Export());
                store.AddEvent(id, "Started over", "The simulated server was set up again with the fault.");
                return View(attempt);
            }

            var lab = FindLab(attempt.LabId);
            if (attempt.Box.Length > 0)
            {
                await Recording(id, "Starting over failed", async () =>
                {
                    await DeployBoxAsync(lab, attempt.Box, exercise);
                    return true;
                });
                store.AddEvent(id, "Started over", "The container was created again with the fault.");
                return View(attempt);
            }
            if (store.Attempts().Any(a => a.LabId == lab.Id && a.Id != id && a.Box.Length == 0 && a.Status == "active"))
                throw new LabException("Another problem is open on this VM. Save or stop it first.", 409);
            await Recording(id, "Starting over failed", () => RestoreBaselineKeeping(lab, id, confirmed));
            var changed = false;
            try
            {
                await vmware.PrepareAsync(lab, exercise, confirmed, CancellationToken.None, () => changed = true);
                await RequireProblemAsync(new VmwareLab(vmware, lab), exercise);
            }
            catch (Exception e)
            {
                attempt = Find(id);
                // The VM no longer holds this problem. A saved copy can still be resumed.
                var saved = attempt.SaveName.Length > 0;
                var reason = $"{e.Message} {(changed ? "The VM may be partly changed: restore it from History." : "The VM is at its clean baseline.")}";
                store.SaveAttempt(attempt with
                {
                    Status = saved ? "paused" : "failed", EndedAt = saved ? null : DateTimeOffset.UtcNow, NeedsRestore = changed, Failure = reason,
                });
                store.AddEvent(id, "Starting over failed", reason, failed: true);
                throw new LabException(reason, 502);
            }
            attempt = Find(id);
            store.SaveAttempt(attempt = attempt with { Status = "active", NeedsRestore = false });
            store.AddEvent(id, "Started over", $"{lab.Name} went back to its baseline and the fault was set up again.");
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    private async Task<bool> RestoreBaselineKeeping(LabRecord lab, string attemptId, bool confirmed)
    {
        await vmware.RestoreAsync(lab, confirmed, CancellationToken.None);
        LeftTheVm(lab.Id, except: attemptId);
        return true;
    }

    public async Task<AttemptView> RestoreAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is null) throw new LabException("A simulated environment needs no restore.");
            if (attempt.Box.Length > 0) throw new LabException("This problem runs in its own container. Start it over instead.", 409);
            if (!attempt.NeedsRestore && attempt.Status != "active") throw new LabException("This attempt has already been restored.", 409);
            await Recording(id, "Restore failed", () => RestoreBaselineAsync(FindLab(attempt.LabId), confirmed));
            return Get(id);
        }
        finally { _gate.Release(); }
    }

    /// <summary>Puts a lab VM back to its baseline at any time, whether or not a problem is open on it.</summary>
    public async Task RestoreLabAsync(string labId, bool confirmed)
    {
        await _gate.WaitAsync();
        try { await RestoreBaselineAsync(FindLab(labId), confirmed); }
        finally { _gate.Release(); }
    }

    private async Task<bool> RestoreBaselineAsync(LabRecord lab, bool confirmed)
    {
        await vmware.RestoreAsync(lab, confirmed, CancellationToken.None);
        LeftTheVm(lab.Id, except: null);
        return true;
    }

    /// <summary>Runs an action on an attempt's VM and, if it fails, keeps why in the attempt's history.</summary>
    private async Task<T> Recording<T>(string attemptId, string failure, Func<Task<T>> action)
    {
        try { return await action(); }
        catch (Exception e)
        {
            store.AddEvent(attemptId, failure, e.Message, failed: true);
            throw;
        }
    }

    // The revert replaced whatever was on the VM. Saved problems wait to be resumed; unsaved ones are over.
    private void LeftTheVm(string labId, string? except)
    {
        // Containers live on the VM's disk, so reverting it removes them.
        foreach (var boxed in store.Attempts().Where(a => a.LabId == labId && a.Box.Length > 0 && a.Status == "active"))
        {
            store.SaveAttempt(boxed with { Status = "abandoned", EndedAt = DateTimeOffset.UtcNow });
            store.AddEvent(boxed.Id, "VM reverted", "Reverting the VM removed this problem's container, so it ended.");
        }
        foreach (var other in store.Attempts().Where(a => a.LabId == labId && a.Box.Length == 0 && a.Id != except && (a.NeedsRestore || a.Status == "active")))
        {
            var status = other.Status != "active" ? other.Status : other.SaveName.Length > 0 ? "paused" : "abandoned";
            store.AddEvent(other.Id, "VM reverted", status switch
            {
                "paused" => "This problem left the VM. Its saved copy can be resumed; changes after that save are gone.",
                "abandoned" when other.Status == "active" => "This problem had no saved copy, so it ended.",
                _ => "The VM was cleaned up after this attempt.",
            });
            store.SaveAttempt(other with
            {
                NeedsRestore = false,
                Status = status,
                EndedAt = status == "paused" ? null : other.EndedAt ?? DateTimeOffset.UtcNow,
            });
        }
    }

    public async Task<AttemptView> SaveProgressAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Active(id);
            if (attempt.LabId is null) throw new LabException("A simulated problem is saved automatically.");
            if (attempt.Box.Length > 0) throw new LabException("A problem in a container is saved automatically.", 409);
            var name = $"{VmwareLabs.SavePrefix}{id[..8]}-{DateTime.UtcNow:MMddHHmmss}";
            var running = await Recording(id, "Save failed",
                () => vmware.SaveProblemAsync(FindLab(attempt.LabId), name, attempt.SaveName, confirmed, CancellationToken.None));
            attempt = Find(id);
            store.SaveAttempt(attempt = attempt with { SaveName = name, SavedAt = DateTimeOffset.UtcNow, SavedRunning = running });
            store.AddEvent(id, "Saved progress", $"The disk was snapshotted with the VM off. The practice service was {(running ? "running" : "stopped")}.");
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    /// <summary>Loads a saved problem back onto its VM, or returns an open one to its last save.</summary>
    public async Task<AttemptView> ResumeAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is null || attempt.SaveName.Length == 0 || attempt.Status is not ("active" or "paused"))
                throw new LabException("There is no saved copy to resume.", 409);
            if (store.Attempts().Any(a => a.LabId == attempt.LabId && a.Id != id && a.Box.Length == 0 && a.Status == "active"))
                throw new LabException("Another problem is open on this VM. Save it and restore the VM first, or give it up.", 409);
            await Recording(id, "Loading the save failed", async () =>
            {
                await vmware.ResumeProblemAsync(FindLab(attempt.LabId), attempt.SaveName, attempt.SavedRunning, confirmed, CancellationToken.None);
                return true;
            });
            attempt = Find(id);
            store.AddEvent(id, "Loaded the saved copy", "The VM went back to the last save.");
            LeftTheVm(attempt.LabId!, except: id);
            store.SaveAttempt(attempt = attempt with { Status = "active", NeedsRestore = false });
            return View(attempt);
        }
        finally { _gate.Release(); }
    }

    public async Task<AttemptView> DeleteSaveAsync(string id, bool confirmed)
    {
        await _gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is null || attempt.SaveName.Length == 0) throw new LabException("There is no saved copy to delete.", 409);
            await vmware.DeleteSaveAsync(FindLab(attempt.LabId), attempt.SaveName, confirmed, CancellationToken.None);
            attempt = Find(id);
            var wasPaused = attempt.Status == "paused"; // the save was all there was of it
            store.AddEvent(id, "Deleted the saved copy", wasPaused ? "Nothing else held this problem, so it ended." : "Its disk space was freed.");
            store.SaveAttempt(attempt = attempt with
            {
                SaveName = "", SavedAt = null,
                Status = wasPaused ? "abandoned" : attempt.Status, EndedAt = wasPaused ? DateTimeOffset.UtcNow : attempt.EndedAt,
            });
            return View(attempt);
        }
        finally { _gate.Release(); }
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
        return attempt.Status == "active" ? attempt : throw new LabException("This attempt is no longer active.", 409);
    }

    public ExerciseDefinition Exercise(AttemptRecord a) => library.Find(a.ExerciseId)
        ?? throw new LabException("This attempt has no server to work on.", 409);

    private LabRecord FindLab(string id) => store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("That lab VM is no longer registered.", 404);

    // An investigation has logs instead of a server, so it has no environment, ticket ladder or VM state.
    private AttemptView InvestigationView(AttemptRecord a, InvestigationKind kind, Rows rows)
    {
        var file = cases?.Find(a.Id);
        // A shift has its hints on alerts rather than on questions.
        var shift = kind == InvestigationKind.Shift ? cases?.FindShift(a.Id) : null;
        var hints = rows.Hints(a.Id).OrderBy(h => h.RequestedAt).Select((h, i) =>
        {
            var question = h.Level / 10 - 1;
            var rule = shift?.Alerts.ElementAtOrDefault(question)?.Rule;
            var list = rule is null ? file?.Questions.ElementAtOrDefault(question)?.Hints : Soc.DetectionRules.Hints.GetValueOrDefault(rule);
            var text = list?.ElementAtOrDefault(h.Level % 10 - 1) ?? "";
            return new HintView(i + 1, $"{(kind == InvestigationKind.Shift ? "Alert" : "Question")} {question + 1}: {text}", h.RequestedAt);
        }).ToArray();
        return new AttemptView(a.Id, a.ExerciseId, kind.Title, kind.Difficulty, file?.Briefing ?? kind.Teaser, a.Seed, "Investigation", null,
            a.Status, a.StartedAt, a.EndedAt, a.Hypothesis, a.Explanation, hints, file?.Questions.Sum(q => q.Hints.Length) ?? 0, false, false,
            a.ResultJson.Length == 0 ? null : JsonSerializer.Deserialize(a.ResultJson, AppJson.Default.Debrief), rows.Review(a.Id),
            rows.Tutor(a.Id), a.Failure, null, rows.Events(a.Id), [], false, true) { WritingOptional = a.WritingOptional };
    }

    private AttemptView View(AttemptRecord a, Rows? rows = null)
    {
        rows ??= OneRow();
        if (InvestigationKind.Find(a.ExerciseId) is { } kind) return InvestigationView(a, kind, rows);
        var definition = library.Find(a.ExerciseId);
        var exercise = definition is null ? null : ExerciseLibrary.Instantiate(definition, a.Seed);
        var hints = rows.Hints(a.Id).Select(h => new HintView(h.Level, exercise?.Hints.ElementAtOrDefault(h.Level - 1) ?? "", h.RequestedAt)).ToArray();
        var lab = a.LabId is null ? null : rows.Labs().FirstOrDefault(l => l.Id == a.LabId);
        return new AttemptView(a.Id, a.ExerciseId, exercise?.Title ?? a.ExerciseId, exercise?.Difficulty ?? 1, exercise?.Ticket ?? "", a.Seed,
            a.LabId is null ? "Simulated" : lab?.Name ?? "Removed VM", a.LabId, a.Status, a.StartedAt, a.EndedAt, a.Hypothesis, a.Explanation,
            hints, exercise?.Hints.Length ?? 0, Available(a, rows), a.NeedsRestore,
            a.ResultJson.Length == 0 ? null : JsonSerializer.Deserialize(a.ResultJson, AppJson.Default.Debrief), rows.Review(a.Id), rows.Tutor(a.Id), a.Failure, a.SaveName.Length > 0 ? a.SavedAt : null, rows.Events(a.Id), [], a.Box.Length > 0)
        {
            WritingOptional = a.WritingOptional,
            Project = exercise is { Project: true }
                ? new(exercise.Deliverables, exercise.Constraints, exercise.Checks.Select(c => c.Label).ToArray()) : null,
        };
    }
}
