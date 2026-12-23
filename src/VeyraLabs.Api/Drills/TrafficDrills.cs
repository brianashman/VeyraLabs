using System.Text;

namespace VeyraLabs.Api.Drills;

/// <summary>Drills that read socket lists, packet captures and firewall rules.</summary>
static class TrafficDrills
{
    public static readonly DrillKind[] All =
    [
        new("tcp-loopback", "TCP", "Listening on loopback only", Loopback),
        new("tcp-port-holder", "TCP", "Who holds the port", PortHolder),
        new("tcp-states", "TCP", "Reading connection states", States),
        new("tcp-handshake", "TCP", "Refused, filtered or connected", Handshake),
        new("fw-nft-verdict", "Firewalls", "First matching nftables rule", NftVerdict),
        new("fw-nft-client", "Firewalls", "Drop or reject, seen from the client", NftClient),
        new("fw-ufw-match", "Firewalls", "Which ufw rule decides", UfwMatch),
        new("fw-ufw-insert", "Firewalls", "A deny rule in the wrong place", UfwInsert),
    ];

    private static readonly (string Name, int Port)[] Services =
    [
        ("postgres", 5432), ("redis-server", 6379), ("nginx", 80), ("node", 3000),
        ("mysqld", 3306), ("memcached", 11211), ("gunicorn", 8000), ("grafana", 3001),
    ];

    private static T Pick<T>(Random r, T[] items) => items[r.Next(items.Length)];

    private static T[] Shuffle<T>(Random r, T[] items)
    {
        var copy = (T[])items.Clone();
        for (var i = copy.Length - 1; i > 0; i--)
        {
            var j = r.Next(i + 1);
            (copy[i], copy[j]) = (copy[j], copy[i]);
        }
        return copy;
    }

    private static string ListenTable((string Address, int Port, string Name, int Pid)[] rows)
    {
        var sb = new StringBuilder("State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\n");
        foreach (var (address, port, name, pid) in rows)
        {
            var peer = address == "[::]" ? "[::]:*" : "0.0.0.0:*";
            sb.Append($"LISTEN 0      {(name == "nginx" ? 511 : 4096),-6} {address,13}:{port,-5} {peer,17}    users:((\"{name}\",pid={pid},fd={3 + pid % 6}))\n");
        }
        return sb.ToString().TrimEnd('\n');
    }

    private static Drill Loopback(Random r)
    {
        var picked = Shuffle(r, Services)[..4];
        var hidden = r.Next(picked.Length);
        var lan = $"10.0.{r.Next(1, 20)}.{r.Next(10, 250)}";
        var rows = picked.Select((s, i) => (i == hidden ? "127.0.0.1" : r.Next(2) == 0 ? "0.0.0.0" : lan,
            s.Port, s.Name, r.Next(500, 30000))).ToArray();
        var target = picked[hidden];
        return new(
            $"This host has the address {lan}. A client on another machine cannot connect to one of these services, although it works on the host itself. No firewall is involved. Which one is it?",
            "$ sudo ss -tlnp\n" + ListenTable(rows),
            [new("Port", target.Port.ToString(), "number"), new("Process name", target.Name)],
            $"{target.Name} listens on 127.0.0.1:{target.Port}. A loopback address only accepts connections from the same machine. The other services listen on {lan} or on 0.0.0.0, which covers every IPv4 address of the host.");
    }

    private static Drill PortHolder(Random r)
    {
        var picked = Shuffle(r, Services)[..4];
        var rows = picked.Select(s => ("0.0.0.0", s.Port, s.Name, r.Next(500, 30000))).ToArray();
        var target = rows[r.Next(rows.Length)];
        return new(
            $"A new service fails to start with \"Address already in use\" for port {target.Item2}. Find the process that already holds it.",
            "$ sudo ss -tlnp\n" + ListenTable(rows),
            [new("Process name", target.Item3), new("PID", target.Item4.ToString(), "number")],
            $"The line with local port {target.Item2} shows users:((\"{target.Item3}\",pid={target.Item4},...)). That process has the listening socket, so a second program cannot bind the same port.");
    }

    private static Drill States(Random r)
    {
        var port = Pick(r, new[] { 443, 8080, 5000, 8443 });
        var local = $"10.0.{r.Next(1, 20)}.{r.Next(10, 250)}";
        var established = r.Next(2, 6);
        var closeWait = r.Next(1, 5);
        var timeWait = r.Next(1, 4);
        var states = new List<string>();
        for (var i = 0; i < established; i++) states.Add("ESTAB");
        for (var i = 0; i < closeWait; i++) states.Add("CLOSE-WAIT");
        for (var i = 0; i < timeWait; i++) states.Add("TIME-WAIT");
        var sb = new StringBuilder("$ ss -tan\nState      Recv-Q Send-Q    Local Address:Port     Peer Address:Port\n");
        sb.Append($"LISTEN     0      4096            0.0.0.0:{port,-5}         0.0.0.0:*\n");
        foreach (var state in Shuffle(r, states.ToArray()))
        {
            var peer = $"10.0.{r.Next(30, 60)}.{r.Next(2, 250)}:{r.Next(32768, 60999)}";
            sb.Append($"{state,-10} {(state == "CLOSE-WAIT" ? 1 : 0),-6} 0 {local,19}:{port,-5} {peer,21}\n");
        }
        return new(
            $"A server application listens on port {port}. Read its connections.",
            sb.ToString().TrimEnd('\n'),
            [
                new("Established connections", established.ToString(), "number"),
                new("Connections waiting for the local application to close them", closeWait.ToString(), "number"),
            ],
            $"There are {established} ESTAB lines. CLOSE-WAIT means the peer has sent its FIN but the local application has not yet closed the socket, and there are {closeWait} of those. TIME-WAIT is the normal wait after a close and needs no action from the application. The LISTEN line is not a connection.");
    }

    private static Drill Handshake(Random r)
    {
        var client = $"10.0.{r.Next(1, 20)}.{r.Next(10, 250)}";
        var server = $"10.0.{r.Next(30, 60)}.{r.Next(10, 250)}";
        var cport = r.Next(32768, 60999);
        var port = Pick(r, new[] { 22, 443, 5432, 6379, 8080 });
        var seq = (uint)r.Next(100_000_000, int.MaxValue);
        var reply = (uint)r.Next(100_000_000, int.MaxValue);
        var hour = r.Next(8, 20);
        var minute = r.Next(0, 60);
        var second = r.Next(0, 40);
        var micro = r.Next(0, 900000);
        var ts = r.Next(1_000_000, 900_000_000);
        var peerTs = r.Next(1_000_000, 900_000_000);
        var scenario = r.Next(3);
        string Time(int s, int us) => $"{hour:00}:{minute:00}:{second + s:00}.{us:000000}";
        string Syn(int s, int us, int tsAdd) => $"{Time(s, us)} IP {client}.{cport} > {server}.{port}: Flags [S], seq {seq}, win 64240, options [mss 1460,sackOK,TS val {ts + tsAdd} ecr 0,nop,wscale 7], length 0\n";

        var sb = new StringBuilder($"$ sudo tcpdump -nn -i eth0 tcp port {port}\n");
        sb.Append(Syn(0, micro, 0));
        string answer, why;
        switch (scenario)
        {
            case 0:
                sb.Append($"{Time(0, micro + 412)} IP {server}.{port} > {client}.{cport}: Flags [R.], seq 0, ack {seq + 1}, win 0, length 0");
                answer = "refused";
                why = "The server answers the SYN at once with a reset, shown as [R.]. The client reports connection refused. Usually nothing is listening on that port, or a firewall rejects with a TCP reset.";
                break;
            case 1:
                sb.Append(Syn(1, micro + 1021, 1001)).Append(Syn(2, micro + 2117, 2002)).Append(Syn(3, micro + 3240, 3003).TrimEnd('\n'));
                answer = "no reply";
                why = "The same SYN with the same sequence number is sent again about once a second and nothing comes back. Recent Linux kernels do this a few times before they wait longer between tries. The client eventually times out. A firewall that drops packets, or a host that cannot be reached, looks like this.";
                break;
            default:
                sb.Append($"{Time(0, micro + 388)} IP {server}.{port} > {client}.{cport}: Flags [S.], seq {reply}, ack {seq + 1}, win 65160, options [mss 1460,sackOK,TS val {peerTs} ecr {ts},nop,wscale 7], length 0\n");
                sb.Append($"{Time(0, micro + 421)} IP {client}.{cport} > {server}.{port}: Flags [.], ack 1, win 502, options [nop,nop,TS val {ts + 1} ecr {peerTs}], length 0");
                answer = "connected";
                why = "SYN, then SYN-ACK shown as [S.], then ACK shown as [.] is the complete three-way handshake, so the connection is open. The SYN-ACK acknowledges the client's sequence number plus one. Without -S, tcpdump then counts from 1, which is why the last line shows ack 1.";
                break;
        }
        return new(
            "A client tries to open a TCP connection. What happened, and which address is the server?",
            sb.ToString(),
            [
                new("Result", answer, "choice", ["connected", "refused", "no reply"]),
                new("Server IP address", server, "ipv4"),
            ],
            why + $" The side that receives the first SYN is the server, here {server}.");
    }

    private sealed record NftCase(string Source, int Port, string Verdict, string DecidedBy, string Ruleset, string Reason);

    private static NftCase Nft(Random r)
    {
        var admin = $"10.{r.Next(1, 200)}.{r.Next(1, 250)}.0";
        var bad = $"192.168.{r.Next(1, 250)}.{r.Next(10, 250)}";
        var web = Pick(r, new[] { 80, 443, 8080 });
        var db = Pick(r, new[] { 5432, 3306, 6379 });
        var policy = r.Next(2) == 0 ? "drop" : "accept";
        var ruleset =
            "$ sudo nft list ruleset\n" +
            "table inet filter {\n" +
            "\tchain input {\n" +
            $"\t\ttype filter hook input priority filter; policy {policy};\n" +
            "\t\tct state established,related accept\n" +
            "\t\tiif \"lo\" accept\n" +
            $"\t\tip saddr {bad} drop\n" +
            $"\t\tip saddr {admin}/24 tcp dport 22 accept\n" +
            "\t\ttcp dport 22 drop\n" +
            $"\t\ttcp dport {web} accept\n" +
            $"\t\ttcp dport {db} reject with tcp reset\n" +
            "\t}\n" +
            "}";
        var inside = admin[..^1] + r.Next(2, 250);
        var outside = $"172.{r.Next(16, 32)}.{r.Next(1, 250)}.{r.Next(2, 250)}";
        var other = Pick(r, new[] { 25, 8000, 9100, 2049 });
        return r.Next(6) switch
        {
            0 => new(inside, 22, "accept", "a rule", ruleset, $"The rule for {admin}/24 and port 22 is the first one that matches, so the packet is accepted."),
            1 => new(outside, 22, "drop", "a rule", ruleset, $"{outside} is not inside {admin}/24, so it skips that accept and hits tcp dport 22 drop."),
            2 => new(bad, web, "drop", "a rule", ruleset, $"The drop for {bad} comes before the accept for port {web}, and the first verdict wins."),
            3 => new(outside, web, "accept", "a rule", ruleset, $"The first rule that matches is tcp dport {web} accept."),
            4 => new(outside, db, "reject", "a rule", ruleset, $"The packet reaches tcp dport {db} reject with tcp reset."),
            _ => new(outside, other, policy, "the chain policy", ruleset, $"No rule matches port {other}, so the chain policy, {policy}, applies."),
        };
    }

    private static Drill NftVerdict(Random r)
    {
        var c = Nft(r);
        return new(
            $"A new TCP connection arrives on eth0 from {c.Source} to port {c.Port}. What does this ruleset do with the first packet, and what decides it?",
            c.Ruleset,
            [
                new("Verdict", c.Verdict, "choice", ["accept", "drop", "reject"]),
                new("Decided by", c.DecidedBy, "choice", ["a rule", "the chain policy"]),
            ],
            c.Reason + " Rules are checked from top to bottom. A new connection does not match the established,related rule, and it did not arrive on lo.");
    }

    private static Drill NftClient(Random r)
    {
        var c = Nft(r);
        var seen = c.Verdict switch { "accept" => "connects", "reject" => "connection refused", _ => "timeout" };
        return new(
            $"A service is listening on port {c.Port} of this host. A client at {c.Source} connects to it over eth0. What does the client see?",
            c.Ruleset,
            [new("Client sees", seen, "choice", ["connects", "connection refused", "timeout"])],
            c.Reason + " An accepted connection reaches the service. A drop sends nothing back, so the client retries and times out. A reject with tcp reset answers immediately, so the client sees connection refused.");
    }

    private static string UfwTable((string To, string Action, string From)[] rules)
    {
        var sb = new StringBuilder("$ sudo ufw status numbered\nStatus: active\n\n     To                         Action      From\n     --                         ------      ----\n");
        for (var i = 0; i < rules.Length; i++)
            sb.Append($"[{i + 1,2}] {rules[i].To,-26} {rules[i].Action,-11} {rules[i].From}\n");
        return sb.ToString().TrimEnd('\n');
    }

    private static Drill UfwMatch(Random r)
    {
        var office = $"10.{r.Next(1, 200)}.{r.Next(1, 250)}.0";
        var bad = $"192.168.{r.Next(1, 250)}.{r.Next(10, 250)}";
        var web = Pick(r, new[] { 80, 443, 8080 });
        var db = Pick(r, new[] { 5432, 3306, 6379 });
        var rules = Shuffle(r, new[]
        {
            (To: "22/tcp", Action: "ALLOW IN", From: $"{office}/24"),
            (To: $"{web}/tcp", Action: "ALLOW IN", From: "Anywhere"),
            (To: $"{db}/tcp", Action: "REJECT IN", From: "Anywhere"),
            (To: "Anywhere", Action: "DENY IN", From: bad),
        });
        var source = r.Next(3) == 0 ? bad : office[..^1] + r.Next(2, 250);
        var port = Pick(r, new[] { 22, web, db, 9100 });
        var number = 0;
        var result = "deny";
        for (var i = 0; i < rules.Length; i++)
        {
            var (to, action, from) = rules[i];
            var toOk = to == "Anywhere" || to == $"{port}/tcp";
            var fromOk = from == "Anywhere" || from == source || (from == $"{office}/24" && source != bad);
            if (!toOk || !fromOk) continue;
            number = i + 1;
            result = action.Split(' ')[0].ToLowerInvariant();
            break;
        }
        var why = number == 0
            ? $"No rule matches a connection from {source} to port {port}, so the default incoming policy, deny, applies."
            : $"Rule {number} is the first one that matches a connection from {source} to port {port}. Later rules are not consulted.";
        return new(
            $"The default incoming policy is deny. A new TCP connection arrives from {source} to port {port}. Which rule number decides it (0 if none matches), and what happens?",
            UfwTable(rules),
            [
                new("Rule number", number.ToString(), "number"),
                new("Result", result, "choice", ["allow", "deny", "reject"]),
            ],
            why);
    }

    private static Drill UfwInsert(Random r)
    {
        var subnet = $"10.{r.Next(1, 200)}.{r.Next(1, 250)}.0";
        var bad = subnet[..^1] + r.Next(2, 250);
        var port = Pick(r, new[] { 5432, 3306, 6379, 8080 });
        var before = r.Next(1, 4);
        var rules = new List<(string, string, string)>();
        foreach (var p in Shuffle(r, new[] { 22, 80, 443 })[..before])
            rules.Add(($"{p}/tcp", "ALLOW IN", "Anywhere"));
        var position = rules.Count + 1;
        rules.Add(($"{port}/tcp", "ALLOW IN", $"{subnet}/24"));
        rules.Add(($"{port}/tcp", "DENY IN", bad));
        return new(
            $"The host {bad} was meant to be blocked from port {port}, but it still connects. You will add the deny again with \"ufw insert N\". What is the largest N that makes it take effect?",
            UfwTable([.. rules]),
            [new("N", position.ToString(), "number")],
            $"ufw stops at the first match. Rule {position} allows the whole of {subnet}/24, which includes {bad}, so the deny below it is never reached. Inserting at position {position} puts the deny in front of that allow. Delete the old deny first, because ufw will not add a rule that already exists.");
    }
}
