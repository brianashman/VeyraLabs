using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class JobLogTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-jobs").FullName;

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_directory, recursive: true);
    }

    [Fact]
    public async Task Work_shows_while_running_and_stays_with_its_result()
    {
        var log = new JobLog(new Store(Path.Combine(_directory, "jobs.sqlite")));

        await log.TrackAsync("Quick and fine", "", keep: false, () => Task.CompletedTask);
        await log.TrackAsync("Download", "775 MB", keep: false, () =>
        {
            log.Step("40%");
            Assert.Equal("40%", Assert.Single(log.List()).Step);
            return Task.CompletedTask;
        });
        await Assert.ThrowsAsync<LabException>(() => log.TrackAsync("Restore", "", keep: false, () => throw new LabException("No snapshot.", 409)));

        var jobs = log.List();
        Assert.Equal(["Restore", "Download"], jobs.Select(j => j.Title));
        Assert.Equal("No snapshot.", jobs[0].Error);
        Assert.All(jobs, j => Assert.NotNull(j.EndedAt));
    }
}
