using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Provisioning;

namespace VeyraLabs.Tests;

public sealed class StorageTests
{
    [Fact]
    public void VmwaresFolderIsReadFromItsPreferencesOrLeftEmpty()
    {
        var file = Path.GetTempFileName();
        try
        {
            var folder = Path.Combine(Path.GetTempPath(), "Virtual Machines");
            File.WriteAllLines(file, [".encoding = \"UTF-8\"", $"prefvmx.defaultVMPath = \"{folder}\""]);
            Assert.Equal(folder, VmHost.VmwareDefaultFolder(file));
            File.WriteAllLines(file, ["prefvmx.defaultVMPath = \"relative\""]);
            Assert.Equal("", VmHost.VmwareDefaultFolder(file));
            Assert.Equal("", VmHost.VmwareDefaultFolder(file + ".missing"));
        }
        finally { File.Delete(file); }
    }
}
