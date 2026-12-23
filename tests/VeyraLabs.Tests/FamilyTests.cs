using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Tests;

public sealed class FamilyTests
{
    private static async Task<bool[]> Check(SimulatedLab lab, ExerciseDefinition exercise)
    {
        var probes = exercise.Checks.Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        return probes.Select((p, i) => p.Passes(outputs[i])).ToArray();
    }

    public static TheoryData<string> Problems() => [.. new ExerciseLibrary().All.Select(d => d.Id)];

    /// <summary>Every built-in problem, with no code to add for a new one: its file carries its own solution.</summary>
    [Theory]
    [MemberData(nameof(Problems))]
    public async Task Each_starts_broken_and_its_solution_solves_it(string id)
    {
        var definition = new ExerciseLibrary().Find(id)!;
        Assert.NotEmpty(definition.Solution);
        // Every approach that gives commands is held to the same test as the main solution.
        var ways = 1 + definition.Approaches.Count(a => a.Solution is not null);
        for (var run = 0; run < 6 * ways; run++)
        {
            var (seed, way) = (run / ways + 1, run % ways);
            var exercise = ExerciseLibrary.Instantiate(definition, seed);
            var lab = new SimulatedLab();
            foreach (var step in exercise.Operations) lab.Machine.Apply(step);
            var before = await Check(lab, exercise);
            Assert.Contains(exercise.Checks.Zip(before), c => !c.First.Collateral && !c.Second);

            // A saved and reloaded machine behaves the same.
            var reloaded = new SimulatedLab();
            reloaded.Machine.Import(lab.Machine.Export());
            var shell = new SimCommands(reloaded.Machine);
            var lines = way == 0 ? exercise.Solution : exercise.Approaches.Where(a => a.Solution is not null).ElementAt(way - 1).Solution!;
            foreach (var line in lines)
            {
                var result = shell.Run(line);
                Assert.True(result.Code == 0, line + ": " + result.Error);
            }
            var after = await Check(reloaded, exercise);
            Assert.All(exercise.Checks.Zip(after), c => Assert.True(c.Second, c.First.Id));
        }
    }

    [Theory]
    [InlineData("sudo systemctl stop search-indexer && sudo systemctl set-property --runtime search-indexer CPUQuota=20%", "boot")]
    [InlineData("sudo systemctl set-property --runtime search-indexer CPUQuota=20%", "boot")]
    [InlineData("sudo systemctl disable --now search-indexer && sudo rm /etc/systemd/system/search-indexer.service", "boot")]
    public async Task A_temporary_limit_or_a_deleted_service_is_not_a_fix(string commands, string fails)
    {
        var exercise = ExerciseLibrary.Instantiate(new ExerciseLibrary().Find("process-runaway")!, 1);
        var lab = new SimulatedLab();
        foreach (var step in exercise.Operations) lab.Machine.Apply(step);
        var result = new SimCommands(lab.Machine).Run(commands);
        Assert.True(result.Code == 0, result.Error);
        var after = await Check(lab, exercise);
        Assert.False(exercise.Checks.Zip(after).Single(c => c.First.Id == fails).Second);
    }

    [Fact]
    public void Scripts_for_a_real_vm_can_be_built_for_every_problem()
    {
        var library = new ExerciseLibrary();
        foreach (var definition in library.All)
        {
            var exercise = ExerciseLibrary.Instantiate(definition, 4);
            Assert.All(exercise.Operations, step => Assert.NotEmpty(OperationCatalog.ToScript(step)));
            Assert.NotEmpty(Families.Tools(exercise));
        }
    }

    [Fact]
    public void A_person_outside_the_team_cannot_use_sudo_or_read_the_report()
    {
        var lab = new SimulatedLab();
        lab.Machine.Apply(new StepSpec { Op = OperationCatalog.InstallShare });
        var shell = new SimCommands(lab.Machine);
        Assert.NotEqual(0, shell.Run("cat /srv/reports/summary.txt").Code);
        Assert.NotEqual(0, shell.Run("sudo -u maria sudo cat /etc/hosts").Code);
        Assert.Equal(0, shell.Run("sudo -u maria cat /srv/reports/summary.txt").Code);
    }

    [Fact]
    public async Task Doing_nothing_earns_no_success_condition()
    {
        var definitions = new ExerciseLibrary().All.Concat(FaultCatalog.All.Select(f => FaultCatalog.Compose("x", "Title", "Something is wrong.", [f])));
        foreach (var definition in definitions)
        {
            var exercise = ExerciseLibrary.Instantiate(definition, 2);
            var lab = new SimulatedLab();
            foreach (var step in exercise.Operations) lab.Machine.Apply(step);
            var passed = await Check(lab, exercise);
            Assert.All(exercise.Checks.Zip(passed).Where(c => !c.First.Collateral), c => Assert.False(c.Second, $"{definition.Id} {c.First.Id}"));
        }
    }

    [Fact]
    public async Task Checking_leaves_no_trace_in_the_journal()
    {
        var exercise = ExerciseLibrary.Instantiate(new ExerciseLibrary().Find("backup-failing")!, 1);
        var lab = new SimulatedLab();
        foreach (var step in exercise.Operations) lab.Machine.Apply(step);
        var before = lab.Machine.Journal.Count;
        await Check(lab, exercise);
        Assert.Equal(before, lab.Machine.Journal.Count);
    }
}
