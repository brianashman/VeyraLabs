using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

/// <summary>A hypothesis or hint that is saved while an attempt is ending must not bring the attempt back.</summary>
public sealed class LateSaveTests : IDisposable
{
    private const string Text = "The service user cannot read its config.";
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-late-").FullName;
    private readonly Store _store;
    private readonly AttemptService _attempts;

    public LateSaveTests()
    {
        _store = new Store(Path.Combine(_directory, "late.sqlite"));
        _attempts = new AttemptService(_store, new ExerciseLibrary(), new VmwareLabs(null!, null!, _store, _ => false));
    }

    public void Dispose() => Directory.Delete(_directory, true);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_save_racing_the_end_of_an_attempt_leaves_it_ended(bool hints)
    {
        for (var round = 0; round < 25; round++)
        {
            var id = (await _attempts.StartAsync("inventory-offline", null, 1, false)).Id;
            _attempts.SetHypothesis(id, Text);
            using var started = new ManualResetEventSlim();
            var saving = Task.Run(() =>
            {
                try
                {
                    for (var i = 0; i < 200; i++)
                    {
                        if (hints) _attempts.RequestHint(id);
                        else _attempts.SetHypothesis(id, Text);
                        started.Set();
                    }
                }
                catch (LabException) { started.Set(); } // the attempt has ended, or there are no more hints
            });
            started.Wait();
            await _attempts.AbandonAsync(id);
            await saving;
            Assert.Equal("abandoned", _store.FindAttempt(id)!.Status);
        }
    }
}
