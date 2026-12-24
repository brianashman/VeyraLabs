using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class ConsequenceTests : IDisposable
{
    private const string Started = "sudo chgrp veyrasvc /etc/veyralab/inventory.conf && sudo chmod 640 /etc/veyralab/inventory.conf && sudo systemctl start veyra-inventory";
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-consequences-").FullName;
    private readonly Store _store;
    private readonly AttemptService _attempts;

    public ConsequenceTests()
    {
        _store = new Store(Path.Combine(_directory, "night.sqlite"));
        _attempts = new AttemptService(_store, new ExerciseLibrary(), new VmwareLabs(null!, null!, _store, _ => false));
    }

    public void Dispose() => Directory.Delete(_directory, true);

    private async Task<string> Start(string exercise) => (await _attempts.StartAsync(exercise, null, 1, false)).Id;

    private async Task Type(string id, string command)
    {
        using var terminal = await _attempts.Terminal(id).OpenTerminalAsync(120, 30, _ => { }, () => { }, CancellationToken.None);
        terminal.Write(command + "\r");
    }

    [Fact]
    public async Task A_fix_that_would_not_last_comes_undone_without_costing_anything()
    {
        var id = await Start("inventory-offline");
        await Type(id, Started);
        Assert.True((await _attempts.HealthAsync(id)).Healthy);

        var back = await _attempts.LeaveAsync(id);
        Assert.False(back.Healthy);
        Assert.Equal("web-01 is down again.", back.Ticket);

        // What passed before the restart still counts: only the start at boot was ever missing.
        var card = (await _attempts.SubmitAsync(id, "The service user could not read the config.")).Debrief!.Card;
        Assert.False(card.Resolved);
        Assert.All(card.Checks.Where(c => c.Collateral), c => Assert.True(c.Passed));
    }

    [Fact]
    public async Task Starting_an_old_attempt_over_leaves_the_rack_to_the_attempt_that_has_it()
    {
        var older = await Start("inventory-offline");
        var newer = await Start("inventory-offline");
        await Type(newer, Started);
        await _attempts.HealthAsync(newer);

        await _attempts.ResetAsync(older, confirmed: false);
        Assert.Equal(newer, _store.FindRack("web-01")?.Attempt);
    }

    [Fact]
    public async Task Closing_the_ticket_early_brings_the_fault_back()
    {
        var id = await Start("inventory-offline");
        await Type(id, Started);
        var view = await _attempts.SubmitAsync(id, "The service user could not read the config.");
        Assert.False(view.Debrief!.Card.Resolved);
        Assert.Equal("web-01 is down again.", (await _attempts.HealthAsync(id)).Ticket);
    }

    [Fact]
    public async Task A_server_that_is_down_is_never_graded_as_solved()
    {
        var id = await Start("inventory-offline");
        await Type(id, Started);
        await _attempts.HealthAsync(id);
        await _attempts.LeaveAsync(id);

        // Only the start at boot is added: the service the restart stopped is left stopped.
        await Type(id, "sudo systemctl enable veyra-inventory");
        Assert.False((await _attempts.HealthAsync(id)).Healthy);

        var card = (await _attempts.SubmitAsync(id, "The service user could not read the config.")).Debrief!.Card;
        Assert.False(card.Resolved);
        Assert.Equal(0, card.Xp);
        // What was shown working before the restart still counts towards the score.
        Assert.Equal(Scoring.UnresolvedCap, card.Score);
    }

    [Fact]
    public async Task Stopping_a_working_service_opens_a_ticket_until_it_runs_again()
    {
        var id = await Start("inventory-offline");
        await Type(id, Started + " && sudo systemctl enable veyra-inventory");
        Assert.True((await _attempts.HealthAsync(id)).Healthy);

        await Type(id, "sudo systemctl stop veyra-inventory");
        Assert.Equal("web-01 is down. Please get it back.", (await _attempts.HealthAsync(id)).Ticket);
        await Type(id, "sudo systemctl start veyra-inventory");
        Assert.Equal(new ServerHealth("active", true), await _attempts.HealthAsync(id));
    }

    [Fact]
    public async Task A_server_switched_off_takes_what_needs_it_down_and_the_setting_undoes_that()
    {
        var db = await Start("disk-deleted-log");
        var web = await Start("inventory-offline");
        await Assert.ThrowsAsync<LabException>(() => _attempts.PowerAsync(db, false));
        await Type(db, "sudo systemctl restart metrics-collector");
        await Type(web, Started + " && sudo systemctl enable veyra-inventory");
        await _attempts.HealthAsync(db);
        await _attempts.HealthAsync(web);

        Assert.True((await _attempts.PowerAsync(db, false)).Off);
        Assert.Equal("web-01 cannot reach db-01.", (await _attempts.HealthAsync(web)).Ticket);
        Assert.Throws<LabException>(() => _attempts.Terminal(db));

        _store.SavePreferences("""{"consequences":"off"}""");
        Assert.True((await _attempts.HealthAsync(web)).Healthy);
        _attempts.Terminal(db);
        _store.SavePreferences("{}");

        Assert.True((await _attempts.PowerAsync(db, true)).Healthy);
        Assert.Equal(new ServerHealth("active", true), await _attempts.HealthAsync(web));
    }
}
