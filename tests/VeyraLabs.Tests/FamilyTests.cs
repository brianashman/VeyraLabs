using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Simulated;

namespace VeyraLabs.Tests;

public sealed class FamilyTests
{
    private static async Task<bool[]> Check(SimulatedLab lab, ExerciseDefinition exercise)
    {
        var probes = exercise.Checks.Select(CheckCatalog.Probe).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        return probes.Select((p, i) => p.Passes(outputs[i])).ToArray();
    }

    [Theory]
    [InlineData("share-new-starter", "sudo usermod -aG reports {user}")]
    [InlineData("share-after-cleanup", "sudo chgrp reports /srv/reports && sudo chmod 2770 /srv/reports")]
    [InlineData("share-new-files", "sudo chmod g+s /srv/reports")]
    [InlineData("backup-not-running", "sudo systemctl enable --now veyra-backup.timer")]
    [InlineData("backup-failing", "sudo chmod +x /opt/veyralab/backup/backup.sh")]
    [InlineData("backup-after-move", "sudo chown backupsvc:backupsvc /var/backups/veyra && sudo systemctl enable veyra-backup.timer")]
    public async Task Each_starts_broken_and_the_taught_fix_solves_it(string id, string fix)
    {
        var definition = new ExerciseLibrary().Find(id)!;
        for (var seed = 1; seed <= 6; seed++)
        {
            var exercise = ExerciseLibrary.Instantiate(definition, seed);
            var lab = new SimulatedLab();
            foreach (var step in exercise.Operations) lab.Machine.Apply(step);
            var before = await Check(lab, exercise);
            Assert.Contains(exercise.Checks.Zip(before), c => !c.First.Collateral && !c.Second);

            // A saved and reloaded machine behaves the same.
            var reloaded = new SimulatedLab();
            reloaded.Machine.Import(lab.Machine.Export());
            var user = exercise.Operations.Select(o => o.Args.GetValueOrDefault("user")).FirstOrDefault(u => u is not null)
                       ?? exercise.Checks.Select(c => c.Args.GetValueOrDefault("user")).FirstOrDefault(u => u is not null) ?? "";
            var result = new SimCommands(reloaded.Machine).Run(fix.Replace("{user}", user));
            Assert.True(result.Code == 0, result.Error);
            var after = await Check(reloaded, exercise);
            Assert.All(exercise.Checks.Zip(after), c => Assert.True(c.Second, c.First.Id));
        }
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
