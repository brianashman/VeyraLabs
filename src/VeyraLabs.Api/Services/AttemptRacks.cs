using System.Collections.Concurrent;
using System.Text.Json;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Services;

// What the night office reads from a server: its health, power and screens.
public sealed partial class AttemptService
{
    /// <summary>
    /// For the night office, whose racks show whether their servers work. Only a simulated server is read; its checks run on
    /// a copy of it, so looking changes nothing. Only the ones that must be solved are run, as when the fault is first set up.
    /// </summary>
    public async Task<ServerHealth> HealthAsync(string id)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            if (attempt.LabId is not null) throw new LabException("Only a simulated server can be watched this way.", 409);
            return await ReadRackAsync(attempt);
        }
        finally { gate.Release(); }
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
        var gate = GateOf(id);
        await gate.WaitAsync();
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
                store.AddEvent(id, "Switched off", $"{server} lost its power in the Operations Room at Wren House.");
            }
            else if (rack.Off)
            {
                var exercise = ExerciseLibrary.Instantiate(Exercise(attempt), attempt.Seed);
                await RestartAsync(sim, exercise, server, rack with { Off = false, Ticket = "" });
                store.AddEvent(id, "Switched on", $"{server} started again.");
            }
            return await ReadRackAsync(attempt);
        }
        finally { gate.Release(); }
    }

    /// <summary>The learner has walked away from a server. If its fix would not last, this is when it comes undone.</summary>
    public async Task<ServerHealth> LeaveAsync(string id)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
        try
        {
            var attempt = Find(id);
            await ReturnAsync(attempt);
            return await ReadRackAsync(attempt);
        }
        finally { gate.Release(); }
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
            throw new LabException($"{server} is switched off. Turn it back on in the Operations Room at Wren House first.", 409);
    }

    /// <summary>
    /// What a screen in the Operations Room at Wren House shows about a server: one fixed command for each view, run on a copy of the
    /// simulated server, so the text is what its terminal would print.
    /// </summary>
    public async Task<ScreenText> LookAsync(string id, string view, string unit)
    {
        var gate = GateOf(id);
        await gate.WaitAsync();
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
        finally { gate.Release(); }
    }
}
