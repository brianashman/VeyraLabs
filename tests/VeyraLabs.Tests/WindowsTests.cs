using VeyraLabs.Api;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

/// <summary>What can be checked without a Windows VM. Each problem was also solved on a real one.</summary>
public class WindowsTests
{
    [Fact]
    public void Windows_problems_are_listed_only_for_Windows_and_build_their_scripts()
    {
        var library = new ExerciseLibrary { Chosen = () => "windows" };
        Assert.Equal(15, library.All.Count);
        var catalog = OperatingSystems.Get("windows").Catalog;
        Assert.NotEmpty(library.Projects);
        Assert.All(library.All.Concat(library.Projects), definition =>
        {
            var exercise = ExerciseLibrary.Instantiate(definition, 1);
            Assert.True(exercise.WholeVm);
            Assert.True(exercise.Project || exercise.Solution.Length > 0);
            Assert.All(exercise.Operations, step => Assert.NotEmpty(catalog.ToScript(step)));
            Assert.All(exercise.Checks, check => Assert.NotEmpty(catalog.Probe(check.Condition).Command));
        });
    }

    [Fact]
    public void Arguments_outside_the_catalog_are_refused()
    {
        var catalog = OperatingSystems.Get("windows").Catalog;
        Assert.Throws<InvalidDataException>(() => catalog.ToScript(new() { Op = "win_install_service", Args = new() { ["port"] = "80'; calc" } }));
        Assert.Throws<InvalidDataException>(() => catalog.ToScript(new() { Op = "run" }));
    }

    [Fact]
    public void A_Windows_lab_needs_a_Server_guest_on_a_host_only_network()
    {
        string[] Vmx(string guest) => [$"guestOS = \"{guest}\"", "ethernet0.present = \"TRUE\"", "ethernet0.connectionType = \"hostonly\"", "ethernet0.generatedAddress = \"00:0c:29:aa:bb:cc\""];
        Assert.True(VmxInspector.Parse(@"C:\w.vmx", Vmx("windows2022srvNext-64"), "windows").Safe);
        Assert.False(VmxInspector.Parse(@"C:\w.vmx", Vmx("windows11-64"), "windows").Safe);
        Assert.False(VmxInspector.Parse(@"C:\w.vmx", Vmx("windows2022srvNext-64")).Safe);
    }
}
