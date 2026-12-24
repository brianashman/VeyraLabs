using System.Text.Json;
using System.Text.RegularExpressions;
using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

/// <summary>The night office shows a rack as broken or working, so each fault it uses must read that way.</summary>
public sealed class NightOfficeTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-night-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    /// <summary>Read from the office's own list, so a new rack is covered without touching this.</summary>
    public static TheoryData<string> Faults()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "VeyraLabs.slnx"))) root = root.Parent;
        var list = File.ReadAllText(Path.Combine(root!.FullName, "web", "src", "night", "rackList.ts"));
        var suits = Regex.Matches(list, "suits: '([^']+)'").Select(m => new Regex(m.Groups[1].Value)).ToArray();
        return [.. new ExerciseLibrary().All.Where(e => e.Os == OperatingSystems.Linux && !e.Project && suits.Any(s => s.IsMatch(e.Id))).Select(e => e.Id)];
    }

    [Theory]
    [MemberData(nameof(Faults))]
    public async Task A_fault_reads_as_broken_until_it_is_fixed(string exercise)
    {
        var store = new Store(Path.Combine(_directory, "night.sqlite"));
        var library = new ExerciseLibrary();
        var attempts = new AttemptService(store, library, new VmwareLabs(null!, null!, store, _ => false));
        var id = (await attempts.StartAsync(exercise, null, 3, false)).Id;
        var before = JsonSerializer.Serialize(store.FindSim(id));
        Assert.False((await attempts.HealthAsync(id)).Healthy);
        foreach (var view in new[] { "status", "services", "logs", "disk", "ports" })
            {
                var text = (await attempts.LookAsync(id, view, exercise.StartsWith("backup") ? "veyra-backup" : "veyra-inventory")).Output;
                Assert.True(text.Length > 0 && !text.Contains("command not found"), $"{view}: {text}");
            }
        // Looking changes nothing, even where the check is to run the backup.
        Assert.Equal(before, JsonSerializer.Serialize(store.FindSim(id)));

        using var terminal = await attempts.Terminal(id).OpenTerminalAsync(80, 24, _ => { }, () => { }, CancellationToken.None);
        foreach (var command in ExerciseLibrary.Instantiate(library.Find(exercise)!, 3).Solution) terminal.Write(command + "\r");

        Assert.True((await attempts.HealthAsync(id)).Healthy);
        Assert.Equal("active", attempts.Get(id).Status);
    }
}
