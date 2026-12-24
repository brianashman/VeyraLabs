using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

// Starting a problem: break a server and confirm that it is broken.
public sealed partial class AttemptService
{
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

        var gate = Gate(labId);
        await gate.WaitAsync();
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
        finally { gate.Release(); }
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
}
