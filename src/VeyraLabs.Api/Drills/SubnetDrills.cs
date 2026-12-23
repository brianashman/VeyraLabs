namespace VeyraLabs.Api.Drills;

/// <summary>IPv4 subnetting exercises. All addresses are private (RFC 1918).</summary>
public static class SubnetDrills
{
    public static readonly DrillKind[] All =
    [
        new("subnet-network-broadcast", "Subnetting", "Network and broadcast address", NetworkBroadcast),
        new("subnet-host-range", "Subnetting", "Usable host range and count", HostRange),
        new("subnet-mask-prefix", "Subnetting", "Mask and prefix length", MaskPrefix),
        new("subnet-same-subnet", "Subnetting", "Same subnet or not", SameSubnet),
        new("subnet-smallest-prefix", "Subnetting", "Smallest subnet for a host count", SmallestPrefix),
        new("subnet-split", "Subnetting", "Split a block into equal subnets", Split),
    ];

    private static uint Mask(int prefix) => uint.MaxValue << (32 - prefix); // prefix 1..30 here

    private static uint Size(int prefix) => 1u << (32 - prefix);

    private static string Ip(uint a) => $"{a >> 24}.{(a >> 16) & 255}.{(a >> 8) & 255}.{a & 255}";

    private static uint PrivateAddress(Random r)
    {
        var low = (uint)r.Next(0x10000);
        return r.Next(3) switch
        {
            0 => 0x0A000000u | ((uint)r.Next(256) << 16) | low,
            1 => 0xAC100000u | ((uint)r.Next(16) << 16) | low,
            _ => 0xC0A80000u | low,
        };
    }

    // An address that is neither the network nor the broadcast address of its subnet.
    private static (uint Address, uint Network, uint Broadcast, int Prefix) HostInSubnet(Random r)
    {
        var prefix = r.Next(18, 31);
        var network = PrivateAddress(r) & Mask(prefix);
        var address = network + (uint)r.Next(1, (int)Size(prefix) - 1);
        return (address, network, network + Size(prefix) - 1, prefix);
    }

    private static string Working(uint network, int prefix) =>
        $"A /{prefix} mask is {Ip(Mask(prefix))} and leaves {32 - prefix} host bits, so each block holds {Size(prefix)} addresses. " +
        $"Clearing the host bits gives the network address {Ip(network)}. " +
        $"Setting all the host bits gives the broadcast address {Ip(network + Size(prefix) - 1)}.";

    private static Drill NetworkBroadcast(Random r)
    {
        var (address, network, broadcast, prefix) = HostInSubnet(r);
        return new($"A host has the address {Ip(address)}/{prefix}. Give the network and broadcast addresses of its subnet.", "",
            [new("Network address", Ip(network), "ipv4"), new("Broadcast address", Ip(broadcast), "ipv4")],
            Working(network, prefix));
    }

    private static Drill HostRange(Random r)
    {
        var (address, network, broadcast, prefix) = HostInSubnet(r);
        var hosts = Size(prefix) - 2;
        return new($"For the subnet that contains {Ip(address)}/{prefix}, give the first and last usable host addresses and the number of usable hosts.", "",
            [new("First usable host", Ip(network + 1), "ipv4"), new("Last usable host", Ip(broadcast - 1), "ipv4"), new("Usable hosts", $"{hosts}", "number")],
            $"{Working(network, prefix)} Usable hosts run from one above the network address to one below the broadcast address, " +
            $"which is {Size(prefix)} minus 2, or {hosts}.");
    }

    private static Drill MaskPrefix(Random r)
    {
        var prefix = r.Next(8, 31);
        var mask = Ip(Mask(prefix));
        var why = $"The mask {mask} is {prefix} one bits followed by {32 - prefix} zero bits, so it is the same as /{prefix}.";
        return r.Next(2) == 0
            ? new($"Write the /{prefix} prefix as a dotted decimal subnet mask.", "", [new("Subnet mask", mask, "ipv4")], why)
            : new($"What prefix length matches the subnet mask {mask}? Answer with the number only.", "",
                [new("Prefix length", $"{prefix}", "number")], why);
    }

    private static Drill SameSubnet(Random r)
    {
        var prefix = r.Next(18, 30);
        var size = Size(prefix);
        // Keep bit (size) clear so that the neighbouring block stays inside the same private range.
        var network = PrivateAddress(r) & Mask(prefix - 1);
        var first = network + (uint)r.Next(1, (int)size - 1);
        var same = r.Next(2) == 0;
        var otherNetwork = same ? network : network + size;
        uint second;
        do second = otherNetwork + (uint)r.Next(1, (int)size - 1);
        while (second == first);

        return new($"With a /{prefix} prefix, are {Ip(first)} and {Ip(second)} in the same subnet?", "",
            [new("Same subnet", same ? "Yes" : "No", "choice", ["Yes", "No"])],
            $"A /{prefix} block holds {size} addresses. The first address is in the network {Ip(network)} and the second is in the network {Ip(otherNetwork)}. " +
            (same ? "The network addresses match, so they are in the same subnet." : "The network addresses differ, so they are in different subnets."));
    }

    private static Drill SmallestPrefix(Random r)
    {
        var hostBits = r.Next(2, 13);
        // The range that needs exactly this many host bits. Two hosts is the floor, which keeps /31 out of the question.
        var hosts = hostBits == 2 ? 2 : r.Next((1 << (hostBits - 1)) - 1, (1 << hostBits) - 1);
        var prefix = 32 - hostBits;
        var whyNotSmaller = hostBits == 2
            ? "This is the smallest ordinary subnet with separate network and broadcast addresses."
            : $"The next smaller subnet, /{prefix + 1}, has only {(1 << (hostBits - 1)) - 2} usable hosts, which is not enough for {hosts}.";
        return new($"A subnet with separate network and broadcast addresses must hold {hosts} usable hosts. What is the longest prefix length (the smallest subnet) that fits them? Answer with the number only.", "",
            [new("Prefix length", $"{prefix}", "number")],
            $"A /{prefix} has {hostBits} host bits, which gives {1 << hostBits} addresses and {(1 << hostBits) - 2} usable hosts. {whyNotSmaller}");
    }

    private static Drill Split(Random r)
    {
        var prefix = r.Next(16, 25);
        var bits = r.Next(1, 5);
        var count = 1 << bits;
        var newPrefix = prefix + bits;
        var network = PrivateAddress(r) & Mask(prefix);
        var index = r.Next(2, count + 1);
        var chosen = network + (uint)(index - 1) * Size(newPrefix);
        return new($"Split {Ip(network)}/{prefix} into {count} equal subnets, numbered from 1 in address order. Give the new prefix length (number only) and the network address of subnet {index}.", "",
            [new("New prefix length", $"{newPrefix}", "number"), new($"Network address of subnet {index}", Ip(chosen), "ipv4")],
            $"Making {count} equal subnets takes {bits} extra network bits, so /{prefix} becomes /{newPrefix}. " +
            $"Each subnet holds {Size(newPrefix)} addresses. Subnet {index} starts {index - 1} times {Size(newPrefix)} addresses after {Ip(network)}, which is {Ip(chosen)}.");
    }
}
