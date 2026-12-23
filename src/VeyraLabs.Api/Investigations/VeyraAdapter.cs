// The only file that touches Veyra's telemetry generator, so keep its types in here:
// swapping the project reference for a package or another source later means changing this file and the project file.
using Veyra.Application.Detections;
using Veyra.Application.Investigations;
using Veyra.Application.Linux;
using Veyra.Core.Telemetry;

namespace VeyraLabs.Api.Investigations;

public sealed class VeyraAdapter : IInvestigationSource
{
    public bool Available => true;

    /// <summary>Where scenarios of our own are: beside the app, or unpacked from the one-file build.</summary>
    public static string ScenarioFolder { get; set; } = Path.Combine(AppContext.BaseDirectory, "scenarios");

    // Scenarios of our own, copied beside the app by the build.
    private static readonly Lazy<InvestigationPack> Added = new(() => InvestigationPack.Load(ScenarioFolder));

    public GeneratedCase Generate(InvestigationKind kind, int seed, CancellationToken cancel)
    {
        if (kind.Id == TwoServers.Id) return TwoServers.Generate(seed); // ours: Veyra has no case across two systems
        // People with habits of their own. A case is saved when it is made, so older ones read as they did.
        InvestigationRequest request = new(kind.Id, (ulong)seed, kind.Days, kind.Employees) { NaturalDays = true, SensorPosture = kind.Posture };
        var made = kind.Linux ? LinuxInvestigationLibrary.Generate(kind.Id, (ulong)seed) : InvestigationLibrary.ListScenarios().Any(s => s.Id == kind.Id)
            ? InvestigationLibrary.Generate(request, cancel)
            : Added.Value.Generate(request, cancel);

        var questions = made.Questions.Select(q => new CaseQuestion(q.Id, q.Prompt, q.AnswerType,
            [.. q.Options.Select(o => new CaseOption(o.Id, o.Text))], [.. q.Hints], q.Answer, q.Explanation, [.. q.EvidenceRecordIds])).ToArray();
        var file = new CaseFile(made.Briefing, made.Organization, made.DnsDomain, made.TimeZone, made.WindowStart, made.Days,
            $"{made.Summary}\n\n{made.Background}", [.. made.Objectives], questions,
            made.MaliciousRecordIds.IsDefaultOrEmpty ? null : [.. made.MaliciousRecordIds]);
        // Records arrive already in one timeline across all sources.
        return new GeneratedCase(file, [.. made.Records.Select(Event)]);
    }

    public Soc.TuningDays GenerateDays(string signal, int seed)
    {
        var made = DetectionDaysLibrary.Generate(signal, (ulong)seed);
        return new(made.Organization, made.WindowStart, made.Days, [.. made.Records.Select(Event)],
            [.. made.Episodes.Select(e => new Soc.TuningEpisode(e.Id, e.Day, e.Attack, e.Title, [.. e.RecordIds]))]);
    }

    private static LogEvent Event(InvestigationRecord r) => new(r.Id, r.Time, r.Source, r.Host, r.EventId,
        Summary(r), [.. r.Fields.Select(f => new LogField(f.Name, f.Value))]);

    /// <summary>One line for the log list. Veyra gives the fields; how to say them is ours.</summary>
    private static string Summary(InvestigationRecord record)
    {
        string Field(string name) => record.Fields.FirstOrDefault(f => f.Name == name)?.Value ?? "";
        if (record.Source.StartsWith("linux.", StringComparison.Ordinal))
            return $"{Field("Program")}: {Field("Message").Trim()}";
        if (record.Source == SourceIds.DnsZeek)
            return $"{Field("id.orig_h")} asked for {Field("query")} ({Field("qtype_name")}) {Field("rcode_name")}";
        if (record.Source == SourceIds.FirewallPfSense)
            return $"{Field("action")} {Field("direction")} {Field("protocol")} {Field("sourceAddress")}:{Field("sourcePort")} to {Field("destinationAddress")}:{Field("destinationPort")}";

        string? Value(string name) => Field(name) is { Length: > 0 } v && v != "-" ? v : null;
        var name = EventName(record.Source, record.EventId);
        string?[] parts =
        [
            Value("TargetUserName") ?? Value("User"),
            Value("IpAddress") is { } ip ? "from " + ip : Value("Address") is { } address ? "from " + address : null,
            Value("LogonType") is { } type ? "logon type " + type : null,
            Value("CommandLine") ?? Value("NewProcessName") ?? Value("QueryName"),
            record.EventId == 4769 ? "for " + Value("ServiceName") : record.EventId == 4728 ? Value("MemberName") : null,
        ];
        var detail = string.Join(", ", parts.Where(p => p is not null));
        return detail.Length == 0 ? name : $"{name}: {detail}";
    }

    private static string EventName(string source, int id) => (source, id) switch
    {
        (SourceIds.WindowsSecurity, 4624) => "Logon succeeded",
        (SourceIds.WindowsSecurity, 4625) => "Logon failed",
        (SourceIds.WindowsSecurity, 4634 or 4647) => "Logoff",
        (SourceIds.WindowsSecurity, 4648) => "Logon with explicit credentials",
        (SourceIds.WindowsSecurity, 4672) => "Special privileges assigned",
        (SourceIds.WindowsSecurity, 4688) => "Process created",
        (SourceIds.WindowsSecurity, 1102) => "Security log cleared",
        (SourceIds.WindowsSecurity, 4720) => "Account created",
        (SourceIds.WindowsSecurity, 4728) => "Added to a domain group",
        (SourceIds.WindowsSecurity, 4732) => "Added to a local group",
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
        _ => "Event " + id.ToString(System.Globalization.CultureInfo.InvariantCulture),
    };
}
