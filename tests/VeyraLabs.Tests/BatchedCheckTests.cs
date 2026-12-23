using VeyraLabs.Api;
using VeyraLabs.Api.Labs.Vmware;
using Xunit;

namespace VeyraLabs.Tests;

public class BatchedCheckTests
{
    [Fact]
    public void Each_check_keeps_its_own_output()
    {
        var script = BatchedChecks.Script(["cd /tmp; exit 3", "echo two"], "MARK");
        Assert.Equal("(\ncd /tmp; exit 3\n) </dev/null\nprintf '%s' MARK\n(\necho two\n) </dev/null\nprintf '%s' MARK\n", script);
        Assert.Equal(["", "two\n"], BatchedChecks.Split("MARKtwo\nMARK", "MARK", 2));
        Assert.Throws<LabException>(() => BatchedChecks.Split("MARK", "MARK", 2));
    }
}
