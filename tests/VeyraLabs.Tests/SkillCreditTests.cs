using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class SkillCreditTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-credit-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    [Fact]
    public async Task A_job_of_another_system_than_the_chosen_one_still_adds_to_its_skills()
    {
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        var library = new ExerciseLibrary(); // Linux is chosen
        var attempts = new AttemptService(store, library, new VmwareLabs(null!, null!, store, _ => false));
        var id = (await attempts.StartAsync("rocky-zone", null, 3, false)).Id;
        attempts.SetHypothesis(id, "The port is open in a zone the card is not in.");
        using var terminal = await attempts.Terminal(id).OpenTerminalAsync(80, 24, _ => { }, () => { }, CancellationToken.None);
        terminal.Write("sudo firewall-cmd --permanent --zone=internal --change-interface=ens160\r");
        await attempts.Terminal(id).RunChecksAsync(["true"], CancellationToken.None);

        var marked = await attempts.SubmitAsync(id, "Moved the network card into the zone with the port.");

        Assert.True(marked.Debrief!.Card.Resolved);
        var view = attempts.Get(id);
        Assert.NotEmpty(view.SkillChanges);
        Assert.All(view.SkillChanges, change => Assert.True(change.After > change.Before, change.Skill));
        Assert.Equal("Rocky Linux", view.CountedUnder);
        Assert.All(Assert.Single(attempts.History()).SkillChanges, change => Assert.True(change.After > 0, change.Skill));
    }

    // The smallest step there is: a problem solved with every hint.
    [Fact]
    public void Every_solved_problem_shows_a_step_in_each_of_its_skills()
    {
        var library = new ExerciseLibrary();
        var silent = new List<string>();
        foreach (var problem in library.Offering)
        {
            var attempt = new AttemptRecord
            {
                Id = "a", ExerciseId = problem.Id, ExerciseVersion = problem.Version, Seed = 1, Status = "completed", Resolved = true,
                Score = 100 - 10 * problem.Hints.Length, StartedAt = DateTimeOffset.UnixEpoch, EndedAt = DateTimeOffset.UnixEpoch,
            };
            var changes = Scoring.SkillChanges([attempt], library, os: problem.Os)["a"];
            silent.AddRange(changes.Where(c => c.After <= c.Before).Select(c => problem.Id + " " + c.Skill));
        }
        Assert.Empty(silent);
    }
}
