using VeyraLabs.Api.Investigations;
using Xunit;

namespace VeyraLabs.Tests;

/// <summary>What a learner could catch a generated incident out on: order, processes, sessions and who ran what.</summary>
public class CoherenceTests
{
    public static TheoryData<string> Kinds() => [.. InvestigationKind.All.Select(k => k.Id)];

    [Theory]
    [MemberData(nameof(Kinds))]
    public void GeneratedRecordsAgreeWithEachOther(string id)
    {
        var kind = InvestigationKind.All.First(k => k.Id == id);
        foreach (var seed in new[] { 3, 42 })
        {
            var events = new VeyraAdapter().Generate(kind, seed, CancellationToken.None).Events;
            var processes = new Dictionary<string, LogEvent>();
            // Sysmon writes a logon ID in capitals and the Security log does not, as on real Windows.
            var logons = new Dictionary<string, LogEvent>(StringComparer.OrdinalIgnoreCase);
            var last = "";
            foreach (var e in events)
            {
                var at = $"seed {seed}, record {e.Id} ({e.Source} {e.EventId})";
                Assert.True(string.CompareOrdinal(e.Time, last) >= 0, at + " is out of order");
                last = e.Time;

                if (e.EventId == 4624) logons[e.Host + Field(e, "TargetLogonId")] = e;
                if (e.EventId is 4634 or 4647 && logons.TryGetValue(e.Host + Field(e, "TargetLogonId"), out var on))
                    Assert.True(Field(on, "TargetUserName") == Field(e, "TargetUserName"), at + " logs off someone else's session");
                // Terminal Services' sign-in line has the matching logon somewhere in the records.
                if (e.EventId == 1149)
                    Assert.True(events.Any(l => l.EventId == 4624 && l.Host == e.Host && Field(l, "IpAddress") == Field(e, "Param3")
                        && Field(l, "TargetUserName") == Field(e, "Param1")), at + " has no logon from that address");

                if (e.EventId != 1 || !e.Source.EndsWith("sysmon", StringComparison.Ordinal)) continue;
                processes[Field(e, "ProcessGuid")] = e;
                if (processes.TryGetValue(Field(e, "ParentProcessGuid"), out var parent))
                    Assert.True(parent.Host == e.Host && Field(parent, "Image") == Field(e, "ParentImage"), at + " has the wrong parent");
                var session = Field(e, "LogonId");
                if (session.ToUpperInvariant() is "" or "0X3E7" or "0X3E4" or "0X3E5") continue;
                Assert.True(logons.TryGetValue(e.Host + session, out var owner), at + " runs in a session nobody signed in to");
                Assert.True(Field(e, "User").EndsWith(Field(owner!, "TargetUserName"), StringComparison.OrdinalIgnoreCase), at + " runs as another user");
            }
        }
    }

    private static string Field(LogEvent e, string name) => e.Fields.FirstOrDefault(f => f.Name == name)?.Value ?? "";
}
