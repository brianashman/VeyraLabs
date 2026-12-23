using Veyra.Labs.Environments;
using Xunit;

namespace VeyraLabs.Tests;

/// <summary>The port checks read the rules as the firewall would, so any sound way of writing them counts.</summary>
public class FirewallRuleTests
{
    [Theory]
    [InlineData("tcp dport 8081 accept", false)]
    [InlineData("tcp dport 8081 counter accept comment \"inventory\"", false)]
    [InlineData("tcp dport { 22, 8081 } accept;", false)]
    [InlineData("tcp dport 8000-8100 accept", false)]
    [InlineData("tcp dport 8081 accept\n        tcp dport 8081 drop", false)]
    [InlineData("tcp dport 8081 drop\n        tcp dport 8081 accept", true)]
    [InlineData("tcp dport 80810 accept", true)]
    [InlineData("tcp dport 22 accept", true)]
    public void A_default_drop_firewall_is_read_in_order(string rules, bool blocked) =>
        Assert.Equal(blocked, NetworkFaults.Blocks($"chain input {{\n        type filter hook input priority 0; policy drop;\n        {rules}\n}}", 8081));
}
