using VeyraLabs.Api;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

/// <summary>What can be checked without a Rocky Linux VM. The problems have not yet been run on a real one.</summary>
public class RockyTests
{
    [Fact]
    public void Rocky_problems_are_listed_only_for_Rocky_and_take_the_whole_VM()
    {
        var library = new ExerciseLibrary { Chosen = () => "rocky" };
        Assert.Equal(9, library.All.Count);
        var catalog = OperatingSystems.Get("rocky").Catalog;
        Assert.All(library.All, definition =>
        {
            var exercise = ExerciseLibrary.Instantiate(definition, 1);
            Assert.True(exercise.WholeVm);
            Assert.NotEmpty(exercise.Solution);
            Assert.NotEmpty(Families.Skills(definition));
            Assert.All(exercise.Operations, step => Assert.NotEmpty(catalog.ToScript(step)));
            Assert.All(exercise.Checks, check => Assert.NotEmpty(catalog.Probe(check.Condition).Command));
        });
    }

    [Fact]
    public void Arguments_outside_the_catalog_are_refused()
    {
        var catalog = OperatingSystems.Get("rocky").Catalog;
        Assert.Throws<InvalidDataException>(() => catalog.ToScript(new() { Op = "rocky_web_on_new_port", Args = new() { ["port"] = "80; reboot" } }));
        Assert.Throws<InvalidDataException>(() => catalog.ToScript(new() { Op = "run" }));
        Assert.Throws<InvalidDataException>(() => catalog.Probe(new() { Type = "rocky_labels_permanent", Args = new() { ["path"] = "/var/../etc" } }));
    }

    [Fact]
    public void Setting_SELinux_aside_does_not_count()
    {
        var probe = OperatingSystems.Get("rocky").Catalog.Probe(new() { Type = "rocky_selinux_enforcing" });
        Assert.Contains("getenforce", probe.Command);
        Assert.True(probe.Passes("ok\n"));
        Assert.False(probe.Passes(""));
    }
}
