// The only file that touches Veyra. It is left out of the build when Veyra is not present, so keep Veyra types in here:
// swapping the project reference for a package or another source later means changing this file and the project file.
using System.Globalization;
using Veyra.Application.Runs;
using Veyra.Core.Primitives;
using Veyra.Core.Scenarios;
using Veyra.Core.Simulation;
using Veyra.Core.Telemetry;

namespace VeyraLabs.Api.Investigations;

public sealed class VeyraAdapter : IInvestigationSource
{
    private const int WarmUpDays = 1;
    private static readonly DateOnly FirstDay = new(2026, 3, 2);

    public bool Available => true;

    public GeneratedCase Generate(InvestigationKind kind, int seed, CancellationToken cancel)
    {
        var model = BuiltInContent.Model;
        var zone = RunGenerator.HeadquartersTimeZone(model);
        var spec = new RunSpecification((ulong)seed, kind.Id, zone.ToUtc(FirstDay, TimeOnly.MinValue), kind.Days, kind.Employees,
            WarmUpDays, RunGenerator.DefaultSensorPosture(model));
        var collector = new Collector();
        var summary = RunGenerator.Generate(spec, model, collector, cancel);
        var report = summary.Scenario;

        var misconfigurations = BuiltInContent.Catalog.Misconfigurations.Select(m => new CaseOption(m.Id, m.Description)).ToArray();
        var questions = report.Questions.Select(q =>
        {
            var answer = report.Answers.First(a => a.Ref == q.Ref);
            var options = q.AnswerType == "misconfiguration" ? misconfigurations
                : q.Options.IsDefaultOrEmpty ? [] : q.Options.Select(o => new CaseOption(o.Key, o.Value)).ToArray();
            return new CaseQuestion(q.Id, q.Prompt, q.AnswerType, options,
                q.Hints.IsDefaultOrEmpty ? [] : q.Hints.OrderBy(h => h.Level).Select(h => h.Text).ToArray(),
                answer.Value, answer.Explanation ?? "", answer.Records.IsDefaultOrEmpty ? [] : [.. answer.Records]);
        }).ToArray();

        var file = new CaseFile(report.Briefing, summary.Organization, summary.DnsDomain, zone.Id.ToString(),
            spec.WindowStart.ToString(), spec.Days, $"{report.Summary}\n\n{report.Background}", [.. report.Objectives], questions);
        // Each sink is already in order; the explorer shows one timeline across all of them.
        var events = collector.Events.OrderBy(e => e.Time, StringComparer.Ordinal).ThenBy(e => e.Id, StringComparer.Ordinal).ToArray();
        return new GeneratedCase(file, events);
    }

    /// <summary>Takes records straight from the engine. Provenance (which records are the attack) is deliberately dropped.</summary>
    private sealed class Collector : ISimulationOutput
    {
        public List<LogEvent> Events { get; } = [];

        public void DeclareSink(SinkInfo sink) { }
        public void Complete() { }

        public void Write(SinkInfo sink, SequencedRecord<TelemetryRecord> record, ProvenanceEntry provenance)
        {
            var time = record.Record.Timestamp.ToString();
            var id = record.Id.ToString();
            var (eventId, summary, fields) = record.Record switch
            {
                WindowsEventRecord e => Windows(e),
                ZeekDnsRecord d => (0, $"{d.OrigHost} asked for {d.Query} ({d.QTypeName}) {d.RCodeName}", Dns(d)),
                FirewallLogRecord f => (0, $"{f.Action} {f.Direction} {f.ProtocolName} {f.SourceIp}:{f.SourcePort} to {f.DestinationIp}:{f.DestinationPort}", Firewall(f)),
                _ => (0, sink.Channel, []),
            };
            Events.Add(new(id, time, record.Record.Source, sink.Host, eventId, summary, fields));
        }

        private static (int, string, LogField[]) Windows(WindowsEventRecord e)
        {
            var fields = e.Data.Select(p => new LogField(p.Key, p.Value)).ToArray();
            string? Value(string name) => fields.FirstOrDefault(f => f.Name == name)?.Value is { Length: > 0 } v && v != "-" ? v : null;
            var name = EventName(e.Source, e.EventId);
            string?[] parts =
            [
                Value("TargetUserName") ?? Value("User"),
                Value("IpAddress") is { } ip ? "from " + ip : Value("Address") is { } address ? "from " + address : null,
                Value("LogonType") is { } type ? "logon type " + type : null,
                Value("CommandLine") ?? Value("QueryName"),
            ];
            var detail = string.Join(", ", parts.Where(p => p is not null));
            return (e.EventId, detail.Length == 0 ? name : $"{name}: {detail}", fields);
        }

        private static string EventName(string source, int id) => (source, id) switch
        {
            (SourceIds.WindowsSecurity, 4624) => "Logon succeeded",
            (SourceIds.WindowsSecurity, 4625) => "Logon failed",
            (SourceIds.WindowsSecurity, 4634 or 4647) => "Logoff",
            (SourceIds.WindowsSecurity, 4648) => "Logon with explicit credentials",
            (SourceIds.WindowsSecurity, 4672) => "Special privileges assigned",
            (SourceIds.WindowsSecurity, 4688) => "Process created",
            (SourceIds.WindowsSecurity, 4740) => "Account locked out",
            (SourceIds.WindowsSecurity, 4767) => "Account unlocked",
            (SourceIds.WindowsSecurity, 4768) => "Kerberos ticket requested",
            (SourceIds.WindowsSecurity, 4769) => "Kerberos service ticket requested",
            (SourceIds.WindowsSecurity, 4771) => "Kerberos pre-authentication failed",
            (SourceIds.WindowsSecurity, 4776) => "Credential validation",
            (SourceIds.WindowsSecurity, 4778) => "Session reconnected",
            (SourceIds.WindowsSecurity, 4779) => "Session disconnected",
            (SourceIds.WindowsSysmon, 1) => "Process created",
            (SourceIds.WindowsSysmon, 3) => "Network connection",
            (SourceIds.WindowsSysmon, 5) => "Process ended",
            (SourceIds.WindowsSysmon, 22) => "DNS query",
            (SourceIds.WindowsTerminalServices, 21) => "Remote session logon",
            (SourceIds.WindowsTerminalServices, 23) => "Remote session logoff",
            (SourceIds.WindowsTerminalServices, 24) => "Remote session disconnected",
            (SourceIds.WindowsTerminalServices, 25) => "Remote session reconnected",
            (SourceIds.WindowsTerminalServices, 1149) => "Remote connection authenticated",
            _ => "Event " + id.ToString(CultureInfo.InvariantCulture),
        };

        private static LogField[] Dns(ZeekDnsRecord d) =>
        [
            new("id.orig_h", d.OrigHost), new("id.orig_p", Number(d.OrigPort)), new("id.resp_h", d.RespHost),
            new("query", d.Query), new("qtype_name", d.QTypeName), new("rcode_name", d.RCodeName ?? ""),
            new("answers", string.Join(", ", d.Answers)), new("uid", d.Uid),
        ];

        private static LogField[] Firewall(FirewallLogRecord f) =>
        [
            new("action", f.Action), new("direction", f.Direction), new("interface", f.Interface), new("protocol", f.ProtocolName),
            new("sourceAddress", f.SourceIp), new("sourcePort", Number(f.SourcePort)), new("destinationAddress", f.DestinationIp),
            new("destinationPort", Number(f.DestinationPort)), new("rule", Number(f.RuleNumber)), new("tcpFlags", f.TcpFlags ?? ""),
        ];

        private static string Number(int value) => value.ToString(CultureInfo.InvariantCulture);
    }
}
