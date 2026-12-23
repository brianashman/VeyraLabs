namespace VeyraLabs.Api.Drills;

/// <summary>Reading what dig, a DHCP client and dnsmasq print.</summary>
public static class NameDrills
{
    public static readonly DrillKind[] All =
    [
        new("dns-status", "DNS", "Read the status of a lookup", DnsStatus),
        new("dns-cname", "DNS", "Follow a CNAME chain", DnsCname),
        new("dns-ttl", "DNS", "Read the TTL of a cached answer", DnsTtl),
        new("dns-server", "DNS", "Who answered, and with what authority", DnsServer),
        new("dhcp-lease", "DHCP", "Read a lease from the client journal", DhcpLease),
        new("dhcp-failure", "DHCP", "Find where the exchange stopped", DhcpFailure),
        new("dhcp-options", "DHCP", "Read the options dnsmasq sent", DhcpOptions),
    ];

    private static readonly string[] Hosts = ["app", "api", "db", "files", "mail", "git", "wiki", "metrics"];
    private static readonly string[] Zones = ["example.com", "corp.internal", "lab.internal"];

    private static string Pick(Random r, string[] items) => items[r.Next(items.Length)];

    private static string Soa(string zone, int ttl) =>
        $"{zone}.\t\t{ttl}\tIN\tSOA\tns1.{zone}. hostmaster.{zone}. 2026122301 7200 3600 1209600 300";

    private static string Dig(Random r, string name, string status, string server, string[] answer,
        string[]? authority = null, bool aa = false, bool ra = true)
    {
        authority ??= [];
        var flags = "qr" + (aa ? " aa" : "") + " rd" + (ra ? " ra" : "");
        var lines = new List<string>
        {
            $"$ dig {name}",
            "",
            $"; <<>> DiG 9.20.4 <<>> {name}",
            ";; global options: +cmd",
            ";; Got answer:",
            $";; ->>HEADER<<- opcode: QUERY, status: {status}, id: {r.Next(1000, 65536)}",
            $";; flags: {flags}; QUERY: 1, ANSWER: {answer.Length}, AUTHORITY: {authority.Length}, ADDITIONAL: 1",
        };
        if (!ra) lines.Add(";; WARNING: recursion requested but not available");
        lines.AddRange(["", ";; OPT PSEUDOSECTION:", "; EDNS: version: 0, flags:; udp: 1232", ";; QUESTION SECTION:", $";{name}.\t\tIN\tA", ""]);
        if (answer.Length > 0) lines.AddRange([";; ANSWER SECTION:", .. answer, ""]);
        if (authority.Length > 0) lines.AddRange([";; AUTHORITY SECTION:", .. authority, ""]);
        lines.AddRange(
        [
            $";; Query time: {r.Next(1, 60)} msec",
            $";; SERVER: {server}#53({server}) (UDP)",
            $";; WHEN: Wed Dec 23 {r.Next(8, 18):00}:{r.Next(60):00}:{r.Next(60):00} UTC 2026",
            $";; MSG SIZE  rcvd: {r.Next(45, 160)}",
        ]);
        return string.Join('\n', lines);
    }

    private static Drill DnsStatus(Random r)
    {
        string[] meanings =
        [
            "The name exists and has an A record",
            "The name does not exist",
            "The name exists but has no A record",
            "The server could not get an answer",
        ];
        var which = r.Next(4);
        var zone = Pick(r, Zones);
        var name = $"{Pick(r, Hosts)}.{zone}";
        var server = $"10.{r.Next(0, 50)}.{r.Next(0, 10)}.53";
        var ttl = r.Next(60, 301);
        var output = which switch
        {
            0 => Dig(r, name, "NOERROR", server, [$"{name}.\t{ttl}\tIN\tA\t10.{r.Next(50, 200)}.{r.Next(256)}.{r.Next(1, 255)}"]),
            1 => Dig(r, name, "NXDOMAIN", server, [], [Soa(zone, ttl)]),
            2 => Dig(r, name, "NOERROR", server, [], [Soa(zone, ttl)]),
            _ => Dig(r, name, "SERVFAIL", server, []),
        };
        var why = which switch
        {
            0 => "The status is NOERROR and the answer section holds an A record.",
            1 => "NXDOMAIN means no record of any type exists for this name.",
            2 => "NOERROR with ANSWER: 0 means the name exists, but it has no record of the type asked for. This is often called NODATA.",
            _ => "SERVFAIL means the server failed to resolve the name. It says nothing about whether the name exists. Unreachable name servers and failed DNSSEC validation are common causes.",
        };
        return new("What does this result tell you?", output, [new("Meaning", meanings[which], "choice", meanings)], why);
    }

    private static Drill DnsCname(Random r)
    {
        var zone = Pick(r, Zones);
        var name = $"{Pick(r, Hosts)}.{zone}";
        var hops = r.Next(1, 4);
        string[] labels = ["lb", "edge", "pool"];
        var answer = new List<string>();
        var current = name;
        for (var i = 0; i < hops; i++)
        {
            var next = $"{labels[i]}-{r.Next(1, 10)}.{zone}";
            answer.Add($"{current}.\t{r.Next(30, 3600)}\tIN\tCNAME\t{next}.");
            current = next;
        }
        var ip = $"10.{r.Next(256)}.{r.Next(256)}.{r.Next(1, 255)}";
        answer.Add($"{current}.\t{r.Next(30, 600)}\tIN\tA\t{ip}");
        return new($"A client looks up {name}. Follow the answer.",
            Dig(r, name, "NOERROR", "10.0.0.53", [.. answer]),
            [
                new("Address the client connects to", ip, "ipv4"),
                new("Name that owns the A record", current, "text"),
                new("Number of CNAME records followed", hops.ToString(), "number"),
            ],
            $"Each CNAME points to another name. The chain ends at {current}, which holds the A record {ip}.");
    }

    private static Drill DnsTtl(Random r)
    {
        var zone = Pick(r, Zones);
        var name = $"{Pick(r, Hosts)}.{zone}";
        int[] ttls = [300, 600, 900, 1800, 3600];
        var full = ttls[r.Next(ttls.Length)];
        var left = r.Next(20, full - 20);
        var ip = $"192.168.{r.Next(256)}.{r.Next(1, 255)}";
        return new($"The zone publishes {name} with a TTL of {full} seconds. This answer came from a caching resolver.",
            Dig(r, name, "NOERROR", "192.168.0.1", [$"{name}.\t{left}\tIN\tA\t{ip}"]),
            [
                new("Seconds since the resolver cached the record", (full - left).ToString(), "number"),
                new("Longest it may still serve this address, in seconds", left.ToString(), "number"),
            ],
            $"A cache counts the TTL down. {full} minus {left} is {full - left} seconds in the cache. A change made at the zone may not be seen here for another {left} seconds.");
    }

    private static Drill DnsServer(Random r)
    {
        var zone = Pick(r, Zones);
        var name = $"{Pick(r, Hosts)}.{zone}";
        var authoritative = r.Next(2) == 0;
        var server = $"10.{r.Next(256)}.{r.Next(256)}.{r.Next(2, 60)}";
        var ip = $"172.16.{r.Next(256)}.{r.Next(1, 255)}";
        string[] yesNo = ["Yes", "No"];
        return new("Look at the header and the footer of this answer.",
            Dig(r, name, "NOERROR", server, [$"{name}.\t{(authoritative ? 3600 : r.Next(17, 3500))}\tIN\tA\t{ip}"],
                aa: authoritative, ra: !authoritative),
            [
                new("Address of the server that answered", server, "ipv4"),
                new("Is the answer authoritative?", authoritative ? "Yes" : "No", "choice", yesNo),
            ],
            authoritative
                ? $"The SERVER line names {server}. The aa flag is set, so that server holds the zone itself."
                : $"The SERVER line names {server}. There is no aa flag, so the server is passing on what it learned from somewhere else.");
    }

    private static string Mac(Random r) => $"52:54:00:{r.Next(256):x2}:{r.Next(256):x2}:{r.Next(256):x2}";

    private static string Journal(Random r, string host, IEnumerable<(string Process, string Text)> entries)
    {
        var at = new TimeOnly(r.Next(7, 19), r.Next(60), r.Next(40));
        return string.Join('\n', entries.Select((e, i) => $"Dec 23 {at.Add(TimeSpan.FromSeconds(i)):HH':'mm':'ss} {host} {e.Process}: {e.Text}"));
    }

    private static Drill DhcpLease(Random r)
    {
        var net = $"192.168.{r.Next(1, 250)}";
        var server = $"{net}.{r.Next(2, 10)}";
        var ip = $"{net}.{r.Next(50, 200)}";
        var renew = r.Next(1500, 43000);
        var client = $"dhclient[{r.Next(400, 3000)}]";
        var xid = $"0x{r.Next():x8}";
        return new("This is what the client logged when the interface came up.",
            Journal(r, "web01",
            [
                (client, $"DHCPDISCOVER on ens18 to 255.255.255.255 port 67 interval {r.Next(3, 8)} (xid={xid})"),
                (client, $"DHCPOFFER of {ip} from {server}"),
                (client, $"DHCPREQUEST for {ip} on ens18 to 255.255.255.255 port 67 (xid={xid})"),
                (client, $"DHCPACK of {ip} from {server} (xid={xid})"),
                (client, $"bound to {ip} -- renewal in {renew} seconds."),
            ]),
            [
                new("Address the client now has", ip, "ipv4"),
                new("Address of the DHCP server", server, "ipv4"),
                new("Seconds until the client tries to renew", renew.ToString(), "number"),
            ],
            $"Discover, offer, request and acknowledge all appear, so the lease succeeded. The server {server} gave out {ip}, and the client will renew in {renew} seconds.");
    }

    private static Drill DhcpFailure(Random r)
    {
        string[] causes =
        [
            "No DHCP server answered",
            "The server refused the requested address",
            "The server has no free address",
            "Nothing failed, the lease was granted",
        ];
        var which = r.Next(4);
        var mac = Mac(r);
        var net = $"10.{r.Next(256)}.{r.Next(256)}";
        var ip = $"{net}.{r.Next(50, 200)}";
        var d = $"dnsmasq-dhcp[{r.Next(300, 2000)}]";
        var c = $"dhclient[{r.Next(400, 3000)}]";
        var xid = $"0x{r.Next():x8}";
        string Discover(int interval) => $"DHCPDISCOVER on ens18 to 255.255.255.255 port 67 interval {interval} (xid={xid})";
        (string, string)[] entries = which switch
        {
            0 =>
            [
                (c, Discover(3)), (c, Discover(7)), (c, Discover(12)),
                (c, "No DHCPOFFERS received."),
                (c, "No working leases in persistent database - sleeping."),
                ($"avahi-autoipd(ens18)[{r.Next(400, 3000)}]", $"Successfully claimed IP address 169.254.{r.Next(1, 255)}.{r.Next(1, 255)}"),
            ],
            1 =>
            [
                (d, $"DHCPREQUEST(eth0) 192.168.{r.Next(1, 250)}.{r.Next(50, 200)} {mac}"),
                (d, $"DHCPNAK(eth0) 192.168.{r.Next(1, 250)}.{r.Next(50, 200)} {mac} wrong network"),
            ],
            2 =>
            [
                (d, $"DHCPDISCOVER(eth0) {mac} no address available"),
                (d, $"DHCPDISCOVER(eth0) {mac} no address available"),
            ],
            _ =>
            [
                (d, $"DHCPDISCOVER(eth0) {mac}"), (d, $"DHCPOFFER(eth0) {ip} {mac}"),
                (d, $"DHCPREQUEST(eth0) {ip} {mac}"), (d, $"DHCPACK(eth0) {ip} {mac} laptop"),
            ],
        };
        var why = which switch
        {
            0 => "The client sent several discovers and got no offer. It then took a 169.254 link-local address, which only reaches the local segment. Windows calls this APIPA.",
            1 => "DHCPNAK is a refusal. Here the client asked for an address from a different network, so it has to start again with a discover.",
            2 => "The discover reached the server, but dnsmasq logged that no address was available. The pool is used up or no range matches this client.",
            _ => "Discover, offer, request and acknowledge all appear in order, so the client has its lease.",
        };
        return new("What happened?", Journal(r, which == 0 ? "web01" : "gw01", entries),
            [new("Result", causes[which], "choice", causes)], why);
    }

    private static Drill DhcpOptions(Random r)
    {
        var net = $"172.{r.Next(16, 32)}.{r.Next(256)}";
        var gateway = $"{net}.{(r.Next(2) == 0 ? 1 : 254)}";
        var dns = $"{net}.{r.Next(2, 20)}";
        var ip = $"{net}.{r.Next(50, 200)}";
        var mac = Mac(r);
        var hours = r.Next(2, 24); // dnsmasq writes 24 hours as 1d
        var p = $"dnsmasq-dhcp[{r.Next(300, 2000)}]";
        var id = r.NextInt64(100000000, 4000000000);
        return new("dnsmasq runs with log-dhcp. Read what it gave this client.",
            Journal(r, "gw01",
            [
                (p, $"{id} DHCPDISCOVER(eth0) {mac}"),
                (p, $"{id} DHCPOFFER(eth0) {ip} {mac}"),
                (p, $"{id} DHCPREQUEST(eth0) {ip} {mac}"),
                (p, $"{id} DHCPACK(eth0) {ip} {mac} laptop"),
                (p, $"{id} sent size:  4 option: 51 lease-time  {hours}h"),
                (p, $"{id} sent size:  4 option:  1 netmask  255.255.255.0"),
                (p, $"{id} sent size:  4 option:  3 router  {gateway}"),
                (p, $"{id} sent size:  4 option:  6 dns-server  {dns}"),
            ]),
            [
                new("Default gateway", gateway, "ipv4"),
                new("DNS server", dns, "ipv4"),
                new("Lease time in seconds", (hours * 3600).ToString(), "number"),
            ],
            $"Option 3 is the router, which is the default gateway. Option 6 is the DNS server. Option 51 is the lease time, and {hours} hours is {hours * 3600} seconds.");
    }
}
