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

    [Theory]
    [InlineData("inventory-offline")]
    [InlineData("inventory-port-taken")]
    [InlineData("inventory-override")]
    [InlineData("inventory-environment-file")]
    public async Task A_fault_reads_as_broken_until_it_is_fixed(string exercise)
    {
        var store = new Store(Path.Combine(_directory, "night.sqlite"));
        var library = new ExerciseLibrary();
        var attempts = new AttemptService(store, library, new VmwareLabs(null!, null!, store, _ => false));
        var id = (await attempts.StartAsync(exercise, null, 3, false)).Id;
        Assert.False((await attempts.HealthAsync(id)).Healthy);

        using var terminal = await attempts.Terminal(id).OpenTerminalAsync(80, 24, _ => { }, () => { }, CancellationToken.None);
        terminal.Write(ExerciseLibrary.Instantiate(library.Find(exercise)!, 3).Solution[0] + "\r");

        Assert.True((await attempts.HealthAsync(id)).Healthy);
        Assert.Equal("active", attempts.Get(id).Status);
    }
}
