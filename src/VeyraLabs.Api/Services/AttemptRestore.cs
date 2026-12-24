using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

// Starting over, restoring a VM, and saved progress.
public sealed partial class AttemptService
{
    /// <summary>
    /// Puts an open problem back to how it started, with its fault in place. On a real VM that means the clean
    /// baseline followed by the same preparation. Hints and the hypothesis stay, so the score cannot be reset.
    /// </summary>
    public async Task<AttemptView> ResetAsync(string id, bool confirmed)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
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
                if (Consequences.ServerOf(exercise.Id) is { } over && store.FindRack(over)?.Attempt == id) store.DeleteRack(over);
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
        finally { gate.Release(); }
    }

    private async Task<bool> RestoreBaselineKeeping(LabRecord lab, string attemptId, bool confirmed)
    {
        await vmware.RestoreAsync(lab, confirmed, CancellationToken.None);
        LeftTheVm(lab.Id, except: attemptId);
        return true;
    }

    public async Task<AttemptView> RestoreAsync(string id, bool confirmed)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is null) throw new LabException("A simulated environment needs no restore.");
            if (attempt.Box.Length > 0) throw new LabException("This problem runs in its own container. Start it over instead.", 409);
            if (!attempt.NeedsRestore && attempt.Status != "active") throw new LabException("This attempt has already been restored.", 409);
            await Recording(id, "Restore failed", () => RestoreBaselineAsync(FindLab(attempt.LabId), confirmed));
            return Get(id);
        }
        finally { gate.Release(); }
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
        var gate = GateOf(id);
        await gate.WaitAsync();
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
        finally { gate.Release(); }
    }

    /// <summary>Loads a saved problem back onto its VM, or returns an open one to its last save.</summary>
    public async Task<AttemptView> ResumeAsync(string id, bool confirmed)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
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
        finally { gate.Release(); }
    }

    public async Task<AttemptView> DeleteSaveAsync(string id, bool confirmed)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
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
        finally { gate.Release(); }
    }
}
