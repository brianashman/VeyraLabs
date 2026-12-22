using System.Net.Http.Json;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class InventoryTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-inv-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    [Fact]
    public void Lists_existing_library_vms_by_name()
    {
        var vmx = Path.Combine(_directory, "server.vmx");
        File.WriteAllText(vmx, "");
        var inventory = Path.Combine(_directory, "inventory.vmls");
        File.WriteAllLines(inventory,
        [
            $"vmlist1.config = \"{vmx}\"", "vmlist1.DisplayName = \"Lab server\"",
            $"vmlist2.config = \"{Path.Combine(_directory, "deleted.vmx")}\"", "vmlist2.DisplayName = \"Gone\"",
            "vmlist3.config = \"\"",
        ]);

        Assert.Equal([new DiscoveredVm("Lab server", vmx)], VmInventory.Read(inventory));
        Assert.Empty(VmInventory.Read(Path.Combine(_directory, "missing.vmls")));
    }
}
