using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class HistoryTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-history-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    [Fact]
    public async Task History_keeps_each_action_and_what_it_did_to_skills()
    {
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        var attempts = new AttemptService(store, new ExerciseLibrary(), new VmwareLabs(null!, null!, store, _ => false));
        var id = (await attempts.StartAsync("inventory-offline", null, 3, false)).Id;
        attempts.SetHypothesis(id, "The service cannot read its configuration file.");
        attempts.RequestHint(id);
        await attempts.SubmitAsync(id, "Submitted without fixing anything at all.");

        var entry = Assert.Single(attempts.History());
        Assert.Equal(["Started", "Wrote a hypothesis", "Asked for hint 1", "Submitted for checking"], entry.Events.Select(e => e.Action));
        Assert.NotEmpty(entry.SkillChanges);
        Assert.All(entry.SkillChanges, change => Assert.Equal(0, change.After));
    }
}
