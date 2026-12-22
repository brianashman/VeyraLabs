using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class IdleShutdownTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-idle").FullName;

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_directory, recursive: true);
    }

    [Fact]
    public async Task Only_an_unused_vm_is_shut_down_and_only_after_a_warning()
    {
        var store = new Store(Path.Combine(_directory, "i.sqlite"));
        store.SaveLab(new LabRecord("lab1", "Test VM", @"C:\t.vmx", "192.168.69.2", 22, "veyralab", "k", "f", "m", "u", DateTimeOffset.UtcNow));
        var terminalOpen = false;
        var shutDowns = 0;
        var idle = new IdleShutdown(store, (_, _) => Task.FromResult(true), () => false, _ => terminalOpen,
            (_, _) => { shutDowns++; return Task.CompletedTask; });
        var start = DateTimeOffset.UtcNow;
        Task At(double minutes) => idle.TickAsync(start.AddMinutes(minutes), default);

        await At(0);
        await At(500);
        Assert.Equal(0, shutDowns); // off until chosen

        store.SaveVmIdle(new(true, 10));
        await At(0);
        terminalOpen = true;
        await At(60);
        terminalOpen = false;
        await At(65);
        Assert.Null(idle.ShutsDownAt("lab1")); // the wait restarted while the terminal was open

        await At(68.5);
        Assert.NotNull(idle.ShutsDownAt("lab1"));
        Assert.Equal(0, shutDowns);
        await At(71);
        Assert.Equal(1, shutDowns);
    }
}
