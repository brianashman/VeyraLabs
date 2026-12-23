using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Investigations;

namespace VeyraLabs.Tests;

public sealed class DomainMisuseTests : IDisposable
{
    private readonly AppFactory _app = new();

    public void Dispose() => _app.Dispose();

    [Theory]
    [InlineData("veyra.tickets-to-crack", "tickets", 4769)]
    [InlineData("veyra.new-domain-admin", "persist", 4728)]
    public void The_evidence_board_knows_the_domain_records(string id, string stage, int eventId)
    {
        var source = _app.Services.GetRequiredService<IInvestigationSource>();
        var kind = InvestigationKind.Find(id)!;
        foreach (var seed in new[] { 7, 42, 1234 })
        {
            var made = source.Generate(kind, seed, CancellationToken.None);
            var marked = made.File.MaliciousRecords!.ToHashSet();
            var pinned = made.Events.First(e => e.EventId == eventId && marked.Contains(e.Id));
            var check = AttackPaths.Board(kind, made.File, made.Events, [new(pinned.Id, stage), new(made.Events.First(e => !marked.Contains(e.Id)).Id, stage)]);
            Assert.Equal(["right", "notPart"], check.Pins.Select(p => p.Verdict));
            Assert.Contains(AttackPaths.Build(kind, made.File, made.Events).Steps, s => s.Stage == stage);
        }
    }
}
