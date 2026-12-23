using System.Globalization;
using System.Text.Json;
using VeyraLabs.Api.Investigations;

namespace VeyraLabs.Api.Soc;

/// <summary>Something that happened in the generated days, attack or not. Veyra says which.</summary>
public sealed record TuningEpisode(string Id, int Day, bool Attack, string Title, string[] Records);

/// <summary>Several days of one kind of signal, with what really happened.</summary>
public sealed record TuningDays(string Organization, string WindowStart, int Days, LogEvent[] Events, TuningEpisode[] Episodes);

public sealed record TuningChoice(string Value, string Label);
/// <summary>One setting of a rule. The choices run from the loosest to the strictest where they have an order.</summary>
public sealed record TuningSetting(string Id, string Label, TuningChoice[] Choices, string Default);
public sealed record TuningGoal(string Id, string Text, int MaxMissed, int MaxFalse);
public sealed record TuningRule(string Id, string Title, string About, TuningSetting[] Settings, TuningGoal[] Goals, string[] TradeOff);
public sealed record TuningRuleView(TuningRule Rule, string[] Solved);
public sealed record TuningList(bool Available, TuningRuleView[] Rules);

public sealed record RunTuning(Dictionary<string, string>? Values, int? Seed = null);
/// <summary>What the rule did with one episode. Measure is what the rule saw of it, with the settings used.</summary>
public sealed record TuningOutcome(string Id, int Day, string Time, bool Attack, string Title, bool Flagged, string Measure, int Records, LogEvent[] Examples);
/// <summary>Passed and Solved hold goal ids. Explanation is empty until a goal is met.</summary>
public sealed record TuningResult(int Seed, string Organization, int Days, int Events, int Alerts, int Attacks, int Caught,
    int FalseAlarms, TuningOutcome[] Episodes, string[] Passed, string[] Solved, string[] Explanation);

/// <summary>
/// The rules a learner can tune. Veyra generates the days and says what happened in them; a rule here only sees the
/// records, the way a real one would. Any settings that meet a goal pass it.
/// </summary>
public static class TuningRules
{
    private static TuningSetting Numbers(string id, string label, string unit, string standard, params int[] values) =>
        new(id, label, [.. values.Select(v => new TuningChoice(v.ToString(CultureInfo.InvariantCulture), Amount(v, unit)))], standard);

    private static string Amount(int value, string unit) => unit switch
    {
        "" => value.ToString(CultureInfo.InvariantCulture),
        "minutes" when value >= 60 && value % 60 == 0 => value == 60 ? "1 hour" : $"{value / 60} hours",
        "minutes" when value == 0 => "any interval",
        "percent" => $"±{value}%",
        _ => $"{value} {unit}",
    };

    private static TuningSetting Pick(string id, string label, string standard, params (string Value, string Text)[] choices) =>
        new(id, label, [.. choices.Select(c => new TuningChoice(c.Value, c.Text))], standard);

    public static readonly TuningRule[] All =
    [
        new("failed-logons", "Password guessing",
            "Watches failed network logons (4625) on a file server, grouped by the address they come from. It raises one alert for a run of them.",
            [
                Numbers("count", "Alert at", "", "30", 3, 5, 8, 10, 12, 15, 20, 30, 50),
                Pick("measure", "Counting", "failures", ("failures", "failed logons"), ("accounts", "different account names")),
                Numbers("window", "Within", "minutes", "5", 240, 60, 30, 10, 5),
                Pick("from", "From", "any", ("any", "any address"), ("outside", "addresses outside the network only")),
                Pick("success", "Only if", "no", ("no", "(no extra condition)"), ("yes", "a successful logon follows from that address")),
            ],
            [
                new("all", "Catch all four attacks with at most 1 false alarm.", 0, 1),
                new("quiet", "A quiet queue: no false alarms, and miss no more than one attack.", 1, 0),
            ],
            [
                "A low count or a long window catches patient attackers, and also the phone with an old password and the job nobody updated. A high count or a short window stays quiet and lets a slow spray walk past underneath.",
                "Counting account names separates a spray from a broken device, but misses guessing against one account. Real teams often run both rules.",
                "Conditions that look sensible can blind a rule: not every attacker comes from outside, and waiting for a success means hearing nothing until a password has already been found.",
            ]),
        new("discovery-commands", "Looking around",
            "Watches process starts (Sysmon 1) for whoami, net, nltest, ipconfig, quser and systeminfo, grouped by computer and user.",
            [
                Numbers("count", "Alert at", "different commands", "2", 2, 3, 4, 5, 6),
                Numbers("window", "Within", "minutes", "5", 60, 30, 10, 5, 2),
                Pick("who", "Run by", "all", ("all", "anyone"), ("notit", "anyone except IT administrators (adm- accounts)")),
                Pick("hours", "At", "any", ("any", "any time"), ("outside", "night and evening only (18:00 to 08:00)")),
            ],
            [
                new("all", "Catch all three intrusions with at most 2 false alarms.", 0, 2),
                new("quiet", "A quiet queue: no false alarms, and miss no more than one intrusion.", 1, 0),
            ],
            [
                "These commands are how intruders learn where they are, and also how administrators and the help desk work. The count and the window decide how much of ordinary work you are prepared to read.",
                "Leaving out administrators removes most of the noise, and also every intruder who steals an administrator's password, which is what they want most.",
                "Someone who waits a few minutes between commands slips under a short window. Longer windows catch them at the price of adding up unrelated work.",
            ]),
        new("regular-lookups", "Calling home",
            "Watches DNS lookups, grouped by computer and name. Malware often asks for its server on a timer, and so do updaters and monitoring agents.",
            [
                Numbers("count", "Alert at", "lookups", "40", 5, 10, 20, 40, 80),
                Numbers("steadiness", "When 4 in 5 gaps are within", "percent", "5", 50, 25, 10, 5),
                Pick("shortest", "Usual gap at least", "0", ("0", "any interval"), ("10", "10 minutes"), ("45", "45 minutes")),
                Pick("vendors", "Known vendors", "no", ("no", "included"), ("yes", "ignored (antivirus, updater, time server)")),
            ],
            [
                new("all", "Catch all three kinds of malware with at most 1 false alarm.", 0, 1),
                new("quiet", "A quiet queue: no false alarms, and miss no more than one.", 1, 0),
            ],
            [
                "Malware authors add a random wait (jitter) exactly because rules look for even timing. Allowing more jitter catches them, and brings in anything else that is roughly regular.",
                "A list of known vendors is the cheapest way to cut noise. It has to be maintained, and a name on it is never looked at again.",
                "Timing alone cannot tell your own monitoring agent from malware with the same timer. That takes knowing what is installed, which is why the alert still needs a person.",
            ]),
    ];

    private static readonly string[] Vendors = ["sentinelav.example", "vendorsoft.example", "pooltime.example"];
    private static readonly string[] Tools = ["whoami", "net", "nltest", "ipconfig", "quser", "systeminfo"];

    public static TuningRule Find(string id) => All.FirstOrDefault(r => r.Id == id) ?? throw new LabException("Unknown rule.", 404);

    /// <summary>The learner's settings, each checked against what is offered.</summary>
    public static Dictionary<string, string> Checked(TuningRule rule, IReadOnlyDictionary<string, string>? values) =>
        rule.Settings.ToDictionary(s => s.Id, s =>
        {
            var given = values?.GetValueOrDefault(s.Id) ?? s.Default;
            return s.Choices.Any(c => c.Value == given) ? given : throw new LabException($"\"{s.Label}\" has no choice \"{given}\".");
        });

    /// <summary>The records of each alert the rule raises with these settings.</summary>
    public static List<HashSet<string>> Alerts(TuningRule rule, IReadOnlyDictionary<string, string> values, LogEvent[] events)
    {
        int Number(string id) => int.Parse(values[id], CultureInfo.InvariantCulture);
        var alerts = new List<HashSet<string>>();
        switch (rule.Id)
        {
            case "failed-logons":
            {
                var accounts = values["measure"] == "accounts";
                foreach (var from in events.Where(e => e.EventId == 4625).GroupBy(e => Value(e, "IpAddress")))
                {
                    if (values["from"] == "outside" && !DetectionRules.IsExternal(from.Key)) continue;
                    foreach (var run in Bursts([.. from], TimeSpan.FromMinutes(Number("window")),
                                 slice => (accounts ? Distinct(slice, "TargetUserName") : slice.Count) >= Number("count")))
                    {
                        var records = run.Select(e => e.Id).ToHashSet();
                        if (values["success"] == "yes")
                        {
                            DateTimeOffset first = At(run[0]), last = At(run[^1]).AddMinutes(30);
                            var won = events.Where(e => e.EventId == 4624 && Value(e, "IpAddress") == from.Key && At(e) >= first && At(e) <= last).ToArray();
                            if (won.Length == 0) continue;
                            records.UnionWith(won.Select(e => e.Id));
                        }
                        alerts.Add(records);
                    }
                }
                break;
            }
            case "discovery-commands":
            {
                var seen = events.Where(e => e.EventId == 1 && Tools.Contains(Tool(e))
                    && (values["who"] == "all" || !Value(e, "User").Contains("\\adm-", StringComparison.Ordinal))
                    && (values["hours"] == "any" || At(e).Hour is < 8 or >= 18));
                foreach (var who in seen.GroupBy(e => (e.Host, User: Value(e, "User"))))
                    alerts.AddRange(Bursts([.. who], TimeSpan.FromMinutes(Number("window")), slice => slice.Select(Tool).Distinct().Count() >= Number("count"))
                        .Select(run => run.Select(e => e.Id).ToHashSet()));
                break;
            }
            case "regular-lookups":
            {
                foreach (var asked in Lookups(events))
                {
                    var name = Value(asked.First(), "query");
                    if (values["vendors"] == "yes" && Vendors.Any(v => name.EndsWith(v, StringComparison.OrdinalIgnoreCase))) continue;
                    var (usual, share) = Pace([.. asked], Number("steadiness"));
                    if (asked.Count() >= Number("count") && usual >= Math.Max(0.5, Number("shortest")) && share >= 0.8)
                        alerts.Add([.. asked.Select(e => e.Id)]);
                }
                break;
            }
        }
        return alerts;
    }

    public static (TuningOutcome[] Episodes, int Alerts, int FalseAlarms) Judge(TuningRule rule, IReadOnlyDictionary<string, string> values, TuningDays days)
    {
        var alerts = Alerts(rule, values, days.Events);
        var flagged = alerts.SelectMany(a => a).ToHashSet();
        var attackRecords = days.Episodes.Where(e => e.Attack).SelectMany(e => e.Records).ToHashSet();
        var byId = days.Events.ToDictionary(e => e.Id);
        var outcomes = days.Episodes.Select(episode =>
        {
            var records = episode.Records.Select(r => byId[r]).ToArray();
            return new TuningOutcome(episode.Id, episode.Day, records[0].Time, episode.Attack, episode.Title,
                episode.Records.Any(flagged.Contains), Measure(rule, values, records), records.Length, [.. records.Take(4)]);
        }).ToArray();
        return (outcomes, alerts.Count, alerts.Count(a => !a.Overlaps(attackRecords)));
    }

    public static string[] Passed(TuningRule rule, TuningOutcome[] episodes, int falseAlarms)
    {
        var missed = episodes.Count(e => e.Attack && !e.Flagged);
        return [.. rule.Goals.Where(g => missed <= g.MaxMissed && falseAlarms <= g.MaxFalse).Select(g => g.Id)];
    }

    /// <summary>Why the trade-off is what it is, then what one step either way would have changed in these very days.</summary>
    public static string[] Explain(TuningRule rule, IReadOnlyDictionary<string, string> values, TuningDays days)
    {
        var lines = new List<string>(rule.TradeOff);
        var (now, _, falseNow) = Judge(rule, values, days);
        foreach (var setting in rule.Settings)
        {
            var at = Array.FindIndex(setting.Choices, c => c.Value == values[setting.Id]);
            foreach (var next in new[] { at - 1, at + 1 }.Where(i => i >= 0 && i < setting.Choices.Length))
            {
                var changed = new Dictionary<string, string>(values) { [setting.Id] = setting.Choices[next].Value };
                var (then, _, falseThen) = Judge(rule, changed, days);
                var lost = now.Zip(then).Where(p => p.First.Attack && p.First.Flagged && !p.Second.Flagged).Count();
                var found = now.Zip(then).Where(p => p.First.Attack && !p.First.Flagged && p.Second.Flagged).Count();
                var effects = new List<string>();
                if (lost > 0) effects.Add($"miss {lost} more {(lost == 1 ? "attack" : "attacks")}");
                if (found > 0) effects.Add($"catch {found} more {(found == 1 ? "attack" : "attacks")}");
                if (falseThen != falseNow) effects.Add($"get {Math.Abs(falseThen - falseNow)} {(falseThen > falseNow ? "more" : "fewer")} false {(Math.Abs(falseThen - falseNow) == 1 ? "alarm" : "alarms")}");
                if (effects.Count > 0) lines.Add($"With \"{setting.Label}: {setting.Choices[next].Label}\" instead, you would {string.Join(" and ", effects)}.");
            }
        }
        return [.. lines];
    }

    /// <summary>What the rule had to go on for one episode, in the terms of its settings.</summary>
    private static string Measure(TuningRule rule, IReadOnlyDictionary<string, string> values, LogEvent[] records)
    {
        switch (rule.Id)
        {
            case "failed-logons":
            {
                var window = TimeSpan.FromMinutes(int.Parse(values["window"], CultureInfo.InvariantCulture));
                var failed = records.Where(e => e.EventId == 4625).ToArray();
                int most = 0, names = 0;
                foreach (var slice in Windows(failed, window))
                {
                    most = Math.Max(most, slice.Count);
                    names = Math.Max(names, Distinct(slice, "TargetUserName"));
                }
                return $"at most {most} failures and {names} account {(names == 1 ? "name" : "names")} in one window";
            }
            case "discovery-commands":
            {
                var window = TimeSpan.FromMinutes(int.Parse(values["window"], CultureInfo.InvariantCulture));
                var most = Windows(records, window).Max(s => s.Select(Tool).Distinct().Count());
                return $"at most {most} different commands in one window, by {Value(records[0], "User")}";
            }
            default:
            {
                var (usual, share) = Pace(records, int.Parse(values["steadiness"], CultureInfo.InvariantCulture));
                var every = usual >= 90 ? $"{usual / 60:0.#} hours" : $"{usual:0} minutes";
                return $"{records.Length} lookups of {Value(records[0], "query")}, usually {every} apart, {share:P0} of gaps that steady";
            }
        }
    }

    private static IEnumerable<IGrouping<(string, string), LogEvent>> Lookups(LogEvent[] events) =>
        events.Where(e => e.Source == "dns.zeek").GroupBy(e => (Value(e, "id.orig_h"), Value(e, "query")));

    /// <summary>The middle gap in minutes, and the share of gaps within the given percentage of it.</summary>
    private static (double Usual, double Share) Pace(LogEvent[] records, int percent)
    {
        var times = records.Select(At).ToArray();
        var gaps = times.Zip(times.Skip(1), (a, b) => (b - a).TotalMinutes).Order().ToArray();
        if (gaps.Length == 0) return (0, 0);
        var usual = gaps[gaps.Length / 2];
        return (usual, gaps.Count(g => Math.Abs(g - usual) <= usual * percent / 100.0) / (double)gaps.Length);
    }

    /// <summary>For each record, it and those before it that are no older than the window.</summary>
    private static IEnumerable<ArraySegment<LogEvent>> Windows(LogEvent[] records, TimeSpan window)
    {
        var times = records.Select(At).ToArray();
        for (int i = 0, from = 0; i < records.Length; i++)
        {
            while (times[i] - times[from] > window) from++;
            yield return new ArraySegment<LogEvent>(records, from, i - from + 1);
        }
    }

    /// <summary>Records inside any window that is over the line, in runs no further apart than a window.</summary>
    private static List<List<LogEvent>> Bursts(LogEvent[] records, TimeSpan window, Func<ArraySegment<LogEvent>, bool> over)
    {
        var marked = new bool[records.Length];
        foreach (var slice in Windows(records, window))
            if (over(slice)) Array.Fill(marked, true, slice.Offset, slice.Count);

        var runs = new List<List<LogEvent>>();
        foreach (var record in records.Where((_, i) => marked[i]))
        {
            if (runs.Count == 0 || At(record) - At(runs[^1][^1]) > window) runs.Add([]);
            runs[^1].Add(record);
        }
        return runs;
    }

    private static string Value(LogEvent e, string name) => DetectionRules.Value(e, name) ?? "";
    private static string Tool(LogEvent e) => Value(e, "OriginalFileName").Replace(".exe", "", StringComparison.OrdinalIgnoreCase);
    private static int Distinct(IEnumerable<LogEvent> records, string field) => records.Select(e => Value(e, field)).Distinct(StringComparer.OrdinalIgnoreCase).Count();
    private static DateTimeOffset At(LogEvent e) => DateTimeOffset.Parse(e.Time, CultureInfo.InvariantCulture);
}

public sealed class TuningService(string dataDirectory, IInvestigationSource source)
{
    private readonly object _gate = new();
    // The learner changes one setting at a time, so the same days are asked for again and again.
    private (string Rule, int Seed, TuningDays Days)? _last;

    private string ProgressFile => Path.Combine(dataDirectory, "tuning.json");

    public TuningList List()
    {
        var solved = Progress();
        return new(source.Available, [.. TuningRules.All.Select(r => new TuningRuleView(r, solved.GetValueOrDefault(r.Id) ?? []))]);
    }

    public TuningResult Run(string id, RunTuning request)
    {
        var rule = TuningRules.Find(id);
        var values = TuningRules.Checked(rule, request.Values);
        var seed = request.Seed ?? Random.Shared.Next(1, 1_000_000);
        TuningDays days;
        lock (_gate)
        {
            days = _last is { } last && last.Rule == id && last.Seed == seed ? last.Days : source.GenerateDays(id, seed);
            _last = (id, seed, days);
        }
        var (episodes, alerts, falseAlarms) = TuningRules.Judge(rule, values, days);
        var passed = TuningRules.Passed(rule, episodes, falseAlarms);
        var solved = Save(rule.Id, passed);
        return new(seed, days.Organization, days.Days, days.Events.Length, alerts, episodes.Count(e => e.Attack),
            episodes.Count(e => e.Attack && e.Flagged), falseAlarms, episodes, passed, solved,
            passed.Length > 0 ? TuningRules.Explain(rule, values, days) : []);
    }

    private Dictionary<string, string[]> Progress()
    {
        lock (_gate)
        {
            try
            {
                return File.Exists(ProgressFile)
                    ? JsonSerializer.Deserialize(File.ReadAllBytes(ProgressFile), AppJson.Default.DictionaryStringStringArray) ?? []
                    : [];
            }
            catch (JsonException) { return []; }
        }
    }

    private string[] Save(string rule, string[] passed)
    {
        lock (_gate)
        {
            var all = Progress();
            var before = all.GetValueOrDefault(rule) ?? [];
            string[] now = [.. before.Union(passed)];
            if (now.Length == before.Length) return before;
            all[rule] = now;
            Directory.CreateDirectory(dataDirectory);
            File.WriteAllBytes(ProgressFile, JsonSerializer.SerializeToUtf8Bytes(all, AppJson.Default.DictionaryStringStringArray));
            return now;
        }
    }

    /// <summary>Forgets which goals were met.</summary>
    public void Clear()
    {
        lock (_gate) File.Delete(ProgressFile);
    }
}
