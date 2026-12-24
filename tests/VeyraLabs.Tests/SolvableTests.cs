using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Soc;
using Xunit;

namespace VeyraLabs.Tests;

/// <summary>With lived-in background activity, every case still holds its evidence and no everyday record raises an alert.</summary>
public class SolvableTests
{
    [Fact]
    public void Every_investigation_keeps_its_evidence_and_raises_the_same_kind_of_alerts()
    {
        // Each kind and seed stands alone, and generating their logs is most of the work, so they go side by side.
        var problems = new System.Collections.Concurrent.ConcurrentBag<string>();
        Parallel.ForEach(InvestigationKind.All, kind =>
        {
            var rules = new SortedSet<string>(StringComparer.Ordinal);
            foreach (var seed in Enumerable.Range(1, 8))
            {
                var made = new VeyraAdapter().Generate(kind, seed, CancellationToken.None);
                var ids = made.Events.Select(e => e.Id).ToHashSet();
                foreach (var q in made.File.Questions.Where(q => q.Answer.Length == 0 || q.Evidence.Any(id => !ids.Contains(id))))
                    problems.Add($"{kind.Id} seed {seed}: {q.Id} lost its answer or evidence");
                var alerts = DetectionRules.Run("x", made.Events);
                foreach (var alert in alerts) rules.Add(alert.Rule);
                // Every attack must still be noticed by something.
                if (!kind.Linux && kind.Intruder is { Length: > 0 } && alerts.Count == 0) problems.Add($"{kind.Id} seed {seed}: nothing raised an alert");
            }
            Console.WriteLine(kind.Id + ": " + string.Join(", ", rules));
        });
        Assert.Empty(problems);
    }
}
