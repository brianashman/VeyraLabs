using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Tests;

/// <summary>Other ways out of a full filesystem, and the ways that must not count.</summary>
public sealed class FullDiskTests
{
    [Theory]
    [InlineData("disk-deleted-log", "sudo truncate -s 0 /proc/2100/fd/1", "")]
    [InlineData("disk-deleted-log", "sudo systemctl stop metrics-collector", "running")]
    [InlineData("disk-deleted-log", "sudo systemctl disable --now metrics-collector && sudo systemctl start metrics-collector", "boot")]
    [InlineData("disk-no-inodes", "sudo rm /var/lib/shop/sessions/sess_1", "inodes")]
    // As on Ubuntu, find empties the mount point and then exits 1 because the mount point itself is busy.
    [InlineData("disk-no-inodes", "sudo find /var/lib/shop -delete", "settings", 1)]
    [InlineData("disk-no-inodes", "sudo find /var/lib/shop -mindepth 1 -delete", "settings")]
    public async Task The_outcome_is_what_counts(string id, string commands, string fails, int code = 0)
    {
        var exercise = ExerciseLibrary.Instantiate(new ExerciseLibrary().Find(id)!, 1);
        var lab = new SimulatedLab();
        foreach (var step in exercise.Operations) lab.Machine.Apply(step);
        var result = new SimCommands(lab.Machine).Run(commands);
        Assert.True(result.Code == code, result.Error);
        var probes = exercise.Checks.Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        var failed = exercise.Checks.Where((_, i) => !probes[i].Passes(outputs[i])).Select(c => c.Id).ToArray();
        if (fails.Length == 0) Assert.Empty(failed);
        else Assert.Contains(fails, failed);
    }
}
