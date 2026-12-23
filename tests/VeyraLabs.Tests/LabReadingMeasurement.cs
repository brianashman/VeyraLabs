using System.Diagnostics;
using VeyraLabs.Api.Ai;
using Xunit.Abstractions;

namespace VeyraLabs.Tests;

/// <summary>
/// How often requests are understood, by the words alone, the model alone and both together. It needs a loaded model,
/// so it only runs when asked:  $env:VEYRALABS_MEASURE="1"; dotnet test --filter LabReading -l "console;verbosity=detailed"
/// </summary>
public sealed class LabReadingMeasurement(ITestOutputHelper output)
{
    // Text, then what a fair reading holds: system ("" unsaid), subjects ("a|b" accepts either), level (0 unsaid),
    // whether several faults are wanted, and whether it is something no lab holds.
    private sealed record Case(string Text, string System, string[] Subjects, int Level, bool Several = false, bool Missing = false);

    private static Case C(string text, string system, string subjects, int level, bool several = false, bool missing = false) =>
        new(text, system, subjects.Length == 0 ? [] : subjects.Split(','), level, several, missing);

    /// <summary>The first set was used while the reading was being written.</summary>
    private static readonly Case[] Tuned =
    [
        C("a hard SELinux problem", "rocky", "selinux", 3),
        C("something like a real Monday morning", "", "", 0, true),
        C("an easy one about backups", "", "jobs", 1),
        C("a shared folder nobody can use", "", "shared-folder", 0),
        C("Windows: a user cannot sign in", "windows", "accounts", 0),
        C("surprise me", "", "", 0),
        C("I want to get better at networking", "", "network", 0),
        C("give me the hardest thing you have", "", "", 4),
        C("something with systemd for a beginner", "", "services", 1),
        C("the website is down", "", "web|services", 0),
        C("disk space trouble, medium", "", "disk", 2),
        C("practice with sudo rules", "", "sudo", 0),
        C("a firewall one on rocky", "rocky", "firewall", 0),
        C("teach me to debug a kubernetes pod", "", "", 0, false, true),
        C("fix a postgres replication problem", "", "", 0, false, true),
    ];

    /// <summary>Written before the reading was first measured, and not used to tune it.</summary>
    private static readonly Case[] Unseen =
    [
        C("people can't get into their accounts this morning", "", "accounts", 0),
        C("my cron thing never runs", "", "jobs", 0),
        C("the server feels like it is crawling", "", "performance", 0),
        C("something that only shows up after you turn it off and on again", "", "boot", 0),
        C("I keep getting 403 on my nginx pages", "", "web|permissions|selinux", 0),
        C("names are not resolving properly, make it tricky", "", "network", 3),
        C("lock down a leaky server", "", "security", 0),
        C("I'm new to Linux, start me off gently", "linux", "", 1),
        C("PowerShell remoting practice", "windows", "network|firewall", 0),
        C("two people cannot edit each other's files", "", "shared-folder|permissions", 0, true),
        C("yum will not install anything", "rocky", "packages", 0),
        C("we ran out of room on the data drive", "", "disk", 0),
        C("a challenging interview style question about services", "", "services", 3),
        C("make several things go wrong at once", "", "", 0, true),
        C("IIS is giving errors", "windows", "web", 0),
        C("set up my home wifi", "", "", 0, false, true),
        C("write me a poem", "", "", 0, false, true),
        C("an expert level storage problem", "", "disk", 4),
        C("the api will not start and I have 10 minutes", "", "services", 0),
        C("who can read our secrets file?", "", "security|permissions", 0),
    ];

    /// <summary>Written after the reading was last changed because of a miss. Only measured, never tuned against.</summary>
    private static readonly Case[] Held =
    [
        C("my team lost access to their documents", "", "shared-folder|permissions", 0),
        C("I want to practice reading logs for a crashed service", "", "services", 0),
        C("something about timers", "", "jobs", 0),
        C("a really tough one with DNS", "", "network", 4),
        C("nothing comes back after a power cut", "", "boot|services", 0),
        C("red hat: the app is blocked even though permissions look fine", "rocky", "selinux|permissions", 0),
        C("give me anything", "", "", 0),
        C("an intern locked themselves out", "", "accounts", 0),
        C("windows server, the nightly report did not arrive", "windows", "jobs", 0),
        C("the box is out of space again", "", "disk", 0),
        C("harden this machine", "", "security", 0),
        C("a gentle warm up", "", "", 1),
        C("a bad day where lots is broken", "", "", 0, true),
        C("somebody has too much admin power", "", "sudo|security", 0),
        C("clients time out connecting to the api", "", "network|firewall|services", 0),
        C("help me configure an AWS load balancer", "", "", 0, false, true),
        C("how do I cook rice", "", "", 0, false, true),
        C("intermediate user management", "", "accounts", 2),
        C("a process is eating all the cpu", "", "performance", 0),
        C("our intranet certificate is broken", "windows", "web|security", 0),
    ];

    [Fact]
    public async Task Requests_are_understood()
    {
        if (Environment.GetEnvironmentVariable("VEYRALABS_MEASURE") is null) return;
        using var handler = new SocketsHttpHandler();
        var ai = new AiClient(handler);
        var settings = new AiSettings(Model: Environment.GetEnvironmentVariable("VEYRALABS_MODEL") ?? "");
        var model = await ai.ResolveModelAsync(settings, default);
        var desk = new LabDesk(ai, null!, null!, null!);
        foreach (var (name, cases) in new[] { ("tuned", Tuned), ("unseen", Unseen), ("held", Held) })
        {
            int words = 0, alone = 0, both = 0;
            var time = Stopwatch.StartNew();
            foreach (var c in cases)
            {
                var w = LabWishes.FromWords(c.Text);
                var m = await desk.ReadWithModelAsync(settings, model, c.Text, default);
                var merged = LabWishes.Merge(w, m);
                if (Right(c, w)) words++;
                if (Right(c, m)) alone++;
                if (Right(c, merged)) both++;
                else output.WriteLine($"MISS {c.Text} -> {merged.System}/{string.Join(',', merged.Topics)}/{merged.Difficulty}/{merged.Several}/{merged.Unsupported}");
            }
            output.WriteLine($"{model} {name}: words {words}/{cases.Length}, model {alone}/{cases.Length}, both {both}/{cases.Length}, " +
                             $"{time.Elapsed.TotalSeconds / cases.Length:F1} s each");
        }
    }

    // Right means the lab picked would be one the person asked for. An unasked system or level is not held against it
    // when it cannot narrow wrongly: "linux" for unsaid is the app's own default.
    private static bool Right(Case c, LabWish w)
    {
        if (c.Missing) return w.Unsupported;
        if (w.Unsupported) return false;
        var system = w.System == c.System || (c.System is "" or "linux" && w.System is "" or "linux");
        var subjects = c.Subjects.Length == 0
            ? w.Topics.Length == 0
            : w.Topics.Length > 0 && w.Topics.All(t => c.Subjects.Any(s => s.Split('|').Contains(t)));
        return system && subjects && w.Difficulty == c.Level && (!c.Several || w.Several);
    }
}
