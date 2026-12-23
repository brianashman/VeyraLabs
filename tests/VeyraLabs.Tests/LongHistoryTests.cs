using System.Diagnostics;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class LongHistoryTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-long-").FullName;

    public void Dispose() => Directory.Delete(_directory, recursive: true);

    // Reading each attempt's hints and events one by one took 24 seconds for 3,000 attempts.
    // The limit is many times what it takes now, so a slow computer does not fail it.
    [Fact]
    public void History_of_many_attempts_is_read_quickly()
    {
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        var library = new ExerciseLibrary();
        var ids = library.All.Select(e => e.Id).ToArray();
        for (var i = 0; i < 1500; i++)
        {
            var at = DateTimeOffset.UtcNow.AddMinutes(-i);
            store.SaveAttempt(new AttemptRecord
            {
                Id = $"a{i}", ExerciseId = ids[i % ids.Length], ExerciseVersion = 1, Seed = i + 1,
                Status = "completed", StartedAt = at, EndedAt = at, Score = 80, Resolved = true,
            });
            store.AddEvent($"a{i}", "Started", "");
        }
        var attempts = new AttemptService(store, library, new VmwareLabs(null!, null!, store, _ => false));

        var watch = Stopwatch.StartNew();
        var history = attempts.History();

        Assert.Equal(1500, history.Length);
        Assert.All(history, a => Assert.Single(a.Events));
        Assert.True(watch.Elapsed < TimeSpan.FromSeconds(6), $"took {watch.Elapsed}");
    }
}
