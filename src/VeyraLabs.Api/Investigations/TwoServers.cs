using System.Globalization;

namespace VeyraLabs.Api.Investigations;

/// <summary>
/// One break-in across a Linux web server and a Windows file server: in over SSH, a stored Windows password read, then
/// on to Windows. The same account also signs in every night for an honest reason, which has to be told apart.
/// The same seed gives the same records.
/// </summary>
public static class TwoServers
{
    public const string Id = "linux-and-windows-breakin";

    private const string Web = "web01";
    private const string Files = "files01";
    private const string Service = "svc-backup";
    private const string Secrets = "/etc/veyra/push-backup.env";

    public static GeneratedCase Generate(int seed)
    {
        var random = new Random(seed);
        string Pick(params string[] from) => from[random.Next(from.Length)];

        var day = new DateTime(2026, 3, 2, 0, 0, 0, DateTimeKind.Utc);
        var attacker = $"{Pick("203.0.113", "198.51.100")}.{random.Next(11, 240)}";
        var noise = $"192.0.2.{random.Next(11, 240)}";
        var webAddress = $"10.20.0.{random.Next(11, 40)}";
        var adminAddress = $"10.20.5.{random.Next(11, 200)}";
        var admin = Pick("mhale", "rosario", "tkeane");
        var weak = Pick("deploy", "webadmin", "release");
        var added = Pick("helpdesk2", "svc-update", "itsupport");
        var service = Pick("WinDefendUpdate", "HealthMonitorSvc", "PrintHelper");
        var logons = 0x40000 + random.Next(0x1000, 0x8000);

        var events = new List<(DateTime At, LogEvent Event, bool Bad, string Tag)>();

        void Add(DateTime at, string source, string host, int eventId, string summary, bool bad, string tag, params (string, string)[] fields) =>
            events.Add((at, new LogEvent("", at.ToString("O", CultureInfo.InvariantCulture), source, host, eventId, summary,
                [.. fields.Select(f => new LogField(f.Item1, f.Item2))]), bad, tag));

        void Linux(DateTime at, string program, string message, bool bad = false, string tag = "", params (string, string)[] more) =>
            Add(at, "linux.auth", Web, 0, $"{program}: {message.Trim()}", bad, tag,
                [("Program", program), ("PID", random.Next(800, 30000).ToString(CultureInfo.InvariantCulture)), ("Message", message), .. more]);

        void Sudo(DateTime at, string user, string command, bool bad = false, string tag = "") =>
            Linux(at, "sudo", $"   {user} : TTY=pts/1 ; PWD=/home/{user} ; USER=root ; COMMAND={command}", bad, tag, ("User", user), ("CommandLine", command));

        void Ssh(DateTime at, string message, string user, string address, bool bad = false, string tag = "") =>
            Linux(at, "sshd", message, bad, tag, ("User", user), ("IpAddress", address));

        string Logon(DateTime at, string user, string address, int type, bool bad = false, string tag = "")
        {
            var id = "0x" + (logons += random.Next(3, 900)).ToString("x", CultureInfo.InvariantCulture);
            Add(at, "windows.security", Files, 4624, $"Logon succeeded: {user}, from {address}, logon type {type}", bad, tag,
                ("TargetUserName", user), ("TargetDomainName", "FILES01"), ("LogonType", type.ToString(CultureInfo.InvariantCulture)),
                ("IpAddress", address), ("TargetLogonId", id));
            return id;
        }

        void Logoff(DateTime at, string user, string id, bool bad = false) =>
            Add(at, "windows.security", Files, 4634, $"Logoff: {user}", bad, "", ("TargetUserName", user), ("TargetLogonId", id));

        void Process(DateTime at, string user, string logon, string command, bool bad = false, string tag = "") =>
            Add(at, "windows.security", Files, 4688, $"Process created: {command}", bad, tag,
                ("SubjectUserName", user), ("SubjectLogonId", logon), ("CommandLine", command));

        // Everyday work on both servers, the same on the night of the break-in as on any other.
        for (var d = 0; d < 3; d++)
        {
            var date = day.AddDays(d);
            DateTime Time(int hour, int minute) => date.AddHours(hour).AddMinutes(minute).AddSeconds(random.Next(60));

            var run = date.AddHours(1).AddSeconds(random.Next(1, 9));
            Linux(run, "CRON", "(root) CMD (/usr/local/bin/push-backup.sh)", tag: $"cron{d}");
            var copy = Logon(run.AddSeconds(random.Next(2, 6)), Service, webAddress, 3, tag: $"nightly{d}");
            Logoff(run.AddSeconds(random.Next(60, 240)), Service, copy);

            for (var i = random.Next(3, 7); i > 0; i--)
            {
                var name = Pick("admin", "root", "test", "user", "oracle");
                Ssh(Time(random.Next(0, 24), random.Next(60)), $"Failed password for invalid user {name} from {noise} port {random.Next(30000, 60000)} ssh2", name, noise);
            }

            var morning = Time(8, random.Next(5, 50));
            Ssh(morning, $"Accepted publickey for {admin} from {adminAddress} port {random.Next(30000, 60000)} ssh2", admin, adminAddress, tag: $"admin{d}");
            Sudo(morning.AddMinutes(3), admin, "/usr/bin/systemctl status nginx");
            Sudo(morning.AddMinutes(9), admin, "/usr/bin/tail -n 50 /var/log/nginx/error.log");

            var desk = Time(9, random.Next(5, 50));
            var session = Logon(desk, admin, adminAddress, 10);
            Process(desk.AddMinutes(2), admin, session, "\"C:\\Windows\\system32\\mmc.exe\" compmgmt.msc");
            Process(desk.AddMinutes(11), admin, session, "whoami /groups");
            Logoff(desk.AddMinutes(random.Next(20, 90)), admin, session);
        }

        // The break-in, in the early hours of the second day.
        var t = day.AddDays(1).AddHours(2).AddMinutes(random.Next(5, 40));
        for (var i = random.Next(18, 34); i > 0; i--)
            Ssh(t = t.AddSeconds(random.Next(3, 9)), $"Failed password for {weak} from {attacker} port {random.Next(30000, 60000)} ssh2", weak, attacker, true, "guess");
        Ssh(t = t.AddSeconds(random.Next(4, 10)), $"Accepted password for {weak} from {attacker} port {random.Next(30000, 60000)} ssh2", weak, attacker, true, "in");
        Sudo(t = t.AddSeconds(40), weak, "/usr/bin/id", true);
        Sudo(t = t.AddSeconds(35), weak, "/usr/bin/cat /etc/crontab", true);
        Sudo(t = t.AddSeconds(50), weak, "/usr/bin/cat /usr/local/bin/push-backup.sh", true);
        Sudo(t = t.AddSeconds(30), weak, "/usr/bin/cat " + Secrets, true, "secret");
        Sudo(t = t.AddMinutes(2), weak, "/usr/bin/apt-get install -y freerdp2-x11", true, "tool");

        var remote = Logon(t = t.AddMinutes(random.Next(2, 6)), Service, webAddress, 10, true, "over");
        Process(t = t.AddSeconds(30), Service, remote, "whoami /priv", true);
        Process(t = t.AddSeconds(45), Service, remote, "net localgroup Administrators", true);
        Process(t = t.AddSeconds(70), Service, remote, $"net user {added} * /add", true, "add");
        Add(t = t.AddMilliseconds(80), "windows.security", Files, 4720, $"Account created: {added}", true, "created",
            ("TargetUserName", added), ("SubjectUserName", Service), ("SubjectLogonId", remote));
        Process(t = t.AddSeconds(25), Service, remote, $"net localgroup Administrators {added} /add", true);
        Add(t = t.AddMilliseconds(80), "windows.security", Files, 4732, $"Added to a local group: {added}", true, "grouped",
            ("MemberName", added), ("TargetUserName", "Administrators"), ("SubjectUserName", Service), ("SubjectLogonId", remote));
        Add(t = t.AddMinutes(1), "windows.system", Files, 7045, $"A service was installed: {service}", true, "service",
            ("ServiceName", service), ("ImagePath", $"C:\\ProgramData\\{service}\\{service}.exe"), ("AccountName", "LocalSystem"));
        Logoff(t = t.AddMinutes(3), Service, remote, true);
        Ssh(t.AddMinutes(1), $"Disconnected from user {weak} {attacker} port {random.Next(30000, 60000)}", weak, attacker, true);

        var ordered = events.OrderBy(e => e.At).Select((e, i) => (e.Bad, e.Tag, Event: e.Event with { Id = $"r-{i + 1:000000}" })).ToArray();
        string[] Ids(params string[] tags) => [.. ordered.Where(e => tags.Contains(e.Tag)).Select(e => e.Event.Id)];
        static CaseOption[] Options(params string[] texts) => [.. texts.Select((text, i) => new CaseOption(((char)('a' + i)).ToString(), text))];

        CaseQuestion[] questions =
        [
            new("q-attacker-address", "Which outside address did the intruder come from?", "ipAddress", [],
                ["Several addresses fail to sign in. Only one of them gets in.", "Look for an Accepted password line at an unusual hour."],
                attacker, $"{attacker} guessed until a password worked. The other failing address never got in.", Ids("guess", "in")),
            new("q-compromised-account", "Which account on the web server did they take?", "account", [],
                ["Which account do the guesses end on?"], weak, $"The password of {weak} was guessed.", Ids("in")),
            new("q-secret", "Which file gave them what they needed to reach the file server? Give its full path.", "text", [],
                ["Follow the sudo commands after they got in.", "They read the backup script, then the file it takes its password from."],
                Secrets, $"{Secrets} holds the password the nightly copy uses for {Service}.", Ids("secret")),
            new("q-source", "The intruder signed in to the file server. Which address did that sign-in come from?", "ipAddress", [],
                ["It did not come from outside."], webAddress,
                $"It came from the web server itself, {webAddress}, so the file server saw an inside address.", Ids("over")),
            new("q-nightly", $"{Service} signs in to the file server every night. What sets the intruder's sign-in apart?", "singleChoice",
                Options("It came from a different address.", "It was a desktop sign-in (type 10) that then ran commands, not a network sign-in (type 3) that copied and left.", "Nothing: every one of its sign-ins is the intruder's."),
                ["Compare the logon types."], "b",
                "Same account, same address. The nightly job is a network sign-in a moment after cron starts it; this one opened a desktop and typed commands.", Ids("over", "nightly0", "nightly2")),
            new("q-new-account", "Which account did they create on the file server?", "account", [],
                ["Look for event 4720."], added, $"{added} was created and made an administrator.", Ids("created", "grouped")),
            new("q-response", "You change the guessed password on the web server. Is that enough?", "singleChoice",
                Options("Yes, that was how they got in.", "No: the backup password, the new administrator and the new service all still work.", "Yes, if the web server is also restarted."),
                ["List everything they now have."], "b",
                $"{Service}'s password was read, {added} is an administrator and {service} starts by itself. All three need dealing with.", Ids("secret", "created", "service")),
        ];

        var file = new CaseFile(
            "A service nobody installed has appeared on the file server. The web server copies its backups there every night. Work out whether someone has been in, and how far they got.",
            "Harbour Lane Supplies", "harbourlane.internal", "UTC", day.ToString("O", CultureInfo.InvariantCulture), 3,
            $"On the second night someone at {attacker} guessed the password of {weak} on {Web}, read the file holding {Service}'s Windows password, " +
            $"and used it from {Web} to sign in to {Files}. There they made the administrator {added} and installed the service {service}.\n\n" +
            $"The nightly copy signs in to {Files} as {Service} from the same address, which is why the address alone settles nothing.",
            ["Decide whether there was an intrusion", "Follow it from one server to the other", "Tell the intruder's sign-in from the nightly job"],
            questions, [.. ordered.Where(e => e.Bad).Select(e => e.Event.Id)]);

        return new(file, [.. ordered.Select(e => e.Event)]);
    }
}
