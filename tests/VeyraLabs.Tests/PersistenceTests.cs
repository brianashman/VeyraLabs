using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Soc;
using Xunit;

namespace VeyraLabs.Tests;

public class PersistenceTests
{
    [Fact]
    public void Steady_lookups_raise_an_alert_and_everyday_traffic_does_not()
    {
        foreach (var kind in InvestigationKind.All)
        {
            var made = new VeyraAdapter().Generate(kind, 42, CancellationToken.None);
            var steady = DetectionRules.Run("x", made.Events).Where(a => a.Rule == "regular-lookups").ToList();
            if (kind.Id is "service-that-calls-home" or "the-whole-break-in") Assert.Contains("winhealth-status", Assert.Single(steady).Summary);
            else if (kind.Id is "calls-for-updates") Assert.Contains("backupagent", Assert.Single(steady).Summary);
            else Assert.True(steady.Count == 0, kind.Id + ": " + steady.FirstOrDefault()?.Summary);
        }
    }

    [Fact]
    public void A_beacon_shows_in_the_dns_records_and_on_the_attack_path()
    {
        var kind = InvestigationKind.All.First(k => k.Id == "service-that-calls-home");
        foreach (var seed in new[] { 1, 42 })
        {
            var made = new VeyraAdapter().Generate(kind, seed, CancellationToken.None);
            var step = Assert.Single(AttackPaths.Build(kind, made.File, made.Events).Steps, s => s.Title == "Called home");
            Assert.Contains("updates.winhealth-status.example", step.Explanation);
            Assert.True(step.Records >= 18);
        }
    }

    [Fact]
    public void An_administrator_installing_a_service_is_not_marked_as_an_attack()
    {
        var kind = InvestigationKind.All.First(k => k.Id == "service-for-a-reason");
        var made = new VeyraAdapter().Generate(kind, 7, CancellationToken.None);
        var installed = Assert.Single(made.Events, e => e.EventId == 7045);
        Assert.DoesNotContain(installed.Id, made.File.MaliciousRecords ?? []);
        Assert.DoesNotContain(AttackPaths.Build(kind, made.File, made.Events).Steps, s => s.Title == "Left a way back in");
    }

    [Fact]
    public void A_service_left_behind_is_in_the_logs_and_on_the_attack_path()
    {
        var kind = InvestigationKind.All.First(k => k.Id == "service-left-behind");
        foreach (var seed in new[] { 1, 7, 42, 1234 })
        {
            var made = new VeyraAdapter().Generate(kind, seed, CancellationToken.None);
            var installed = Assert.Single(made.Events, e => e.EventId == 7045);
            Assert.Contains(installed.Id, made.File.MaliciousRecords!);
            Assert.Contains(installed.Fields, f => f.Name == "ServiceName" && f.Value == "WinHealthSvc");

            var path = AttackPaths.Build(kind, made.File, made.Events);
            var step = Assert.Single(path.Steps, s => s.Title == "Left a way back in");
            Assert.Contains("WinHealthSvc", step.Explanation);
            Assert.Equal("Left a way back in", path.Steps[^1].Title);
        }
    }
}

public class NewAdministratorTests
{
    [Theory]
    [InlineData("log-wiped", true)]
    [InlineData("log-cleared-for-space", false)]
    public void Only_the_intruders_log_clearing_is_on_the_attack_path(string id, bool attack)
    {
        var kind = InvestigationKind.All.First(k => k.Id == id);
        foreach (var seed in new[] { 1, 7, 42 })
        {
            var made = new VeyraAdapter().Generate(kind, seed, CancellationToken.None);
            Assert.Single(made.Events, e => e.EventId == 1102);
            var steps = AttackPaths.Build(kind, made.File, made.Events).Steps;
            Assert.Equal(attack, steps.Any(s => s.Title == "Tried to cover their tracks"));
        }
    }

    [Theory]
    [InlineData("account-left-behind", true)]
    [InlineData("account-for-a-reason", false)]
    public void Only_the_intruders_account_is_on_the_attack_path(string id, bool attack)
    {
        var kind = InvestigationKind.All.First(k => k.Id == id);
        foreach (var seed in new[] { 1, 7, 42 })
        {
            var made = new VeyraAdapter().Generate(kind, seed, CancellationToken.None);
            Assert.Single(made.Events, e => e.EventId == 4720);
            var steps = AttackPaths.Build(kind, made.File, made.Events).Steps;
            Assert.Equal(attack, steps.Any(s => s.Title == "Made an account of their own"));
        }
    }
}

public class EvidenceBoardTests
{
    [Fact]
    public void Pins_are_judged_against_the_intrusion()
    {
        var kind = InvestigationKind.All.First(k => k.Id == "log-wiped");
        var made = new VeyraAdapter().Generate(kind, 7, CancellationToken.None);
        var cleared = made.Events.Single(e => e.EventId == 1102);
        var innocent = made.Events.First(e => !made.File.MaliciousRecords!.Contains(e.Id));

        var check = AttackPaths.Board(kind, made.File, made.Events, [new(cleared.Id, "cover"), new(innocent.Id, "signin"), new("nothing", "look")]);

        Assert.Equal(["right", "notPart"], check.Pins.Select(p => p.Verdict));
        Assert.Equal(["cover"], check.Found);
        Assert.Contains("Signed in", check.Missed);
        Assert.Equal(check.Steps - 1, check.Missed.Length);
        Assert.Equal("other", AttackPaths.Board(kind, made.File, made.Events, [new(cleared.Id, "signin")]).Pins[0].Verdict);
    }

    [Fact]
    public void Every_investigation_has_a_board_that_can_be_completed()
    {
        foreach (var kind in InvestigationKind.All)
        {
            var made = new VeyraAdapter().Generate(kind, 3, CancellationToken.None);
            var path = AttackPaths.Build(kind, made.File, made.Events);
            var marked = (made.File.MaliciousRecords ?? []).ToHashSet();
            // One record of each stage, labelled as what it shows.
            var pins = made.Events.Where(e => marked.Contains(e.Id) && Stages.Of(e) is not null)
                .GroupBy(e => Stages.Of(e)!).Select(g => new BoardPin(g.First().Id, g.Key)).ToArray();

            var check = AttackPaths.Board(kind, made.File, made.Events, pins);

            Assert.True(check.Missed.Length == 0, kind.Id);
            Assert.True(path.Steps.Count(s => s.Stage.Length > 0) == check.Steps, kind.Id);
            Assert.True(path.Attack == check.Steps > 0, kind.Id);
        }
    }
}
