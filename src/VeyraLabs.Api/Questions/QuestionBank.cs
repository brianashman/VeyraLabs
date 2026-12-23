using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Questions;

/// <summary>
/// One multiple-choice question with its answer. <c>Ops</c> names the faults the answer would give away: while a
/// problem built on any of them is open, the question is held back. <c>Investigation</c> does the same for
/// investigations.
/// </summary>
public sealed record Question(string Id, string Skill, int Difficulty, string Prompt, string Answer, string[] Wrong,
    string Explanation, string[] Ops, bool Investigation = false, string Hint = "")
{
    public string Os { get; init; } = OperatingSystems.Linux;
}

/// <summary>Written and checked by hand in bank.txt, commands.txt and ports.txt, so they need no model.</summary>
public static class QuestionBank
{
    private const string Access = OperationCatalog.ConfigAccess, Service = OperationCatalog.ServiceState, Hosts = OperationCatalog.HostsEntry,
        Value = OperationCatalog.ConfigValue, Program = OperationCatalog.ProgramAccess, Member = OperationCatalog.GroupMember,
        Folder = OperationCatalog.FolderAccess, Timer = OperationCatalog.TimerState, Script = OperationCatalog.ScriptMode,
        Owner = OperationCatalog.BackupOwner, Report = OperationCatalog.ReportMode, Schedule = OperationCatalog.TimerSchedule,
        Source = OperationCatalog.ScriptSource, Mode = OperationCatalog.BackupMode;

    // Asked under Linux until 0.4.0, though they are about Windows.
    private static readonly HashSet<string> MovedToWindows = ["correlate", "logon-fail", "logon-ok", "logon-type-10", "logon-type-3", "lockout-event",
        "new-account-event", "local-admin-event", "new-admin-judge", "cleared-before", "log-cleared", "new-service"];

    /// <summary>The id a saved answer belongs to now, so that moving a question loses nobody's progress.</summary>
    public static string Current(string id) =>
        id.StartsWith("bank.", StringComparison.Ordinal) && MovedToWindows.Contains(id[5..]) ? "bank.win-" + id[5..] : id;

    public static readonly Question[] All = [.. Load("questions-bank.txt"), .. Load("questions-commands.txt"), .. Load("questions-ports.txt"),
        .. Load("questions-security.txt"), .. Load("questions-internals.txt"), .. Load("questions-more.txt"),
        .. Load("questions-windows.txt").Select(q => q with { Os = OperatingSystems.Windows }),
        .. Load("questions-windows-concepts.txt").Select(q => q with { Os = OperatingSystems.Windows }),
        .. Load("questions-rocky.txt").Select(q => q with { Os = OperatingSystems.Rocky }), .. Mine.MyContent.Questions()];

    private static Question[] Load(string name)
    {
        using var stream = typeof(QuestionBank).Assembly.GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return Parse(reader.ReadToEnd(), "src/VeyraLabs.Api/Questions/" + name["questions-".Length..]);
    }

    /// <summary>Reads the format described at the top of bank.txt. A mistake there stops the app, so tests read it.</summary>
    public static Question[] Parse(string text, string file = "the question bank")
    {
        var number = 0;
        InvalidDataException Bad(string problem) => new($"{file} line {number}: {problem}");
        var questions = new List<Question>();
        var skill = "";
        string[]? head = null;
        string prompt = "", answer = "", hint = "";
        var wrong = new List<string>();
        foreach (var raw in text.Split('\n'))
        {
            number++;
            var line = raw.Trim();
            if (line.Length == 0 || line[0] == ';') continue;
            if (line.Length < 3 || line[1] != ' ') throw Bad($"each line starts with one of # = ? + - h e and a space, not \"{line}\".");
            var rest = line[2..].Trim();
            switch (line[0])
            {
                case '#': skill = rest; break;
                case '=': head = rest.Split(' ', StringSplitOptions.RemoveEmptyEntries); (prompt, answer, hint) = ("", "", ""); wrong.Clear(); break;
                case '?': prompt = rest; break;
                case '+': answer = rest; break;
                case '-': wrong.Add(rest); break;
                case 'h': hint = rest; break;
                // The explanation closes a question.
                case 'e':
                    if (head is null || skill.Length == 0 || prompt.Length == 0 || answer.Length == 0 || hint.Length == 0 || wrong.Count != 3)
                        throw Bad("the question ending here is incomplete. It needs a # skill above it, then = id level, ? + h and exactly three - lines before e.");
                    var faults = head.Skip(2).Where(h => h != "!").SelectMany(h => h.Split(',')).Select(Fault).ToArray();
                    if (head.Length < 2 || !int.TryParse(head[1], out var level)) throw Bad("write = id level, such as = my-question 2.");
                    questions.Add(new("bank." + head[0], skill, level, prompt, answer, [.. wrong], rest, faults,
                        head.Contains("!"), hint));
                    head = null;
                    break;
                default: throw Bad($"a line cannot start with \"{line[0]}\". Use # = ? + - h or e.");
            }
        }
        return [.. questions];
    }

    private static string Fault(string name) => name switch
    {
        "access" => Access, "service" => Service, "hosts" => Hosts, "value" => Value, "program" => Program,
        "member" => Member, "folder" => Folder, "timer" => Timer, "script" => Script, "owner" => Owner,
        "rival" => OperationCatalog.InstallRival, "dropin" => OperationCatalog.UnitDropIn, "unit" => OperationCatalog.UnitProgram, "firewall" => OperationCatalog.Firewall, "sources" => OperationCatalog.NameSources,
        _ => throw new InvalidDataException($"Unknown fault in the question bank: {name}"),
    };

    private sealed record Cause(string Key, string Family, string Text);

    private static readonly Cause[] Causes =
    [
        new("unreadable", "service", "The service user could not read its settings file"),
        new("exposed", "service", "Every user could read the settings file that holds the API token"),
        new("stopped", "service", "The service had been stopped"),
        new("boot", "service", "The service was not set to start at boot"),
        new("hosts", "service", "The database name pointed at the wrong address on this server"),
        new("port", "service", "The service listened on a different port from the one being checked"),
        new("dbhost", "service", "The settings named a database host that does not exist"),
        new("program", "service", "The service user could not read the program it was meant to run"),
        new("rival", "service", "Another web server already held the port the service needed"),
        new("dropin", "service", "A drop-in file made the service run as the wrong user"),
        new("sources", "service", "The system was not set to read /etc/hosts, so a correct entry had no effect"),
        new("unitprogram", "service", "The unit file ran a program that did not exist"),
        new("firewall", "service", "A firewall rule dropped the packets before they reached the service"),
        new("allowlist", "service", "The firewall refused everything except a list that had the wrong port on it"),
        new("member", "share", "A person was missing from the team's group"),
        new("foldergroup", "share", "The shared folder belonged to the wrong group"),
        new("setgid", "share", "New files did not take the shared folder's group"),
        new("closed", "share", "The team's group was not allowed to write in the folder"),
        new("outsiders", "share", "Accounts outside the team could get into the shared folder"),
        new("readonly", "share", "The report itself did not allow the team to write to it"),
        new("schedule", "backup", "The timer was set to run far less often than every night"),
        new("source", "backup", "The script copied an out-of-date file"),
        new("open", "backup", "Every account could write in the backup folder"),
        new("timer", "backup", "The timer that starts the job was not active or not enabled"),
        new("script", "backup", "The job's script could not be executed"),
        new("owner", "backup", "The job's user could not write to the destination folder"),
    ];

    /// <summary>What one step of an exercise broke, or nothing when it only sets the scene.</summary>
    private static IEnumerable<string> Broken(StepSpec step)
    {
        string Arg(string name) => step.Args.GetValueOrDefault(name, "");
        switch (step.Op)
        {
            case Access: yield return Arg("mode").EndsWith('4') ? "exposed" : "unreadable"; break;
            case Service:
                if (Arg("running") == "false") yield return "stopped";
                if (Arg("enabled") == "false") yield return "boot";
                break;
            case Hosts: yield return "hosts"; break;
            case Value: yield return Arg("key") == "PORT" ? "port" : "dbhost"; break;
            case Program: yield return "program"; break;
            case OperationCatalog.InstallRival: yield return "rival"; break;
            case OperationCatalog.UnitDropIn: yield return "dropin"; break;
            case OperationCatalog.UnitProgram: yield return "unitprogram"; break;
            case OperationCatalog.NameSources: yield return "sources"; break;
                case OperationCatalog.Firewall: yield return Arg("mode") == "allowlist" ? "allowlist" : "firewall"; break;
            case Member when Arg("member") == "false": yield return "member"; break;
            case Folder: yield return Arg("group") != TeamShare.Group ? "foldergroup" : Arg("mode") == "770" ? "setgid" : Arg("mode") == "2777" ? "outsiders" : "closed"; break;
            case Timer when Arg("running") == "false" || Arg("enabled") == "false": yield return "timer"; break;
            case Script: yield return "script"; break;
            case Report when Arg("mode") == "640": yield return "readonly"; break;
            case Schedule when Arg("when") == "monthly": yield return "schedule"; break;
            case Source when Arg("source") == "old": yield return "source"; break;
            case Mode when Arg("mode") == "777": yield return "open"; break;
            case Owner when Arg("owner") != BackupJob.User: yield return "owner"; break;
        }
    }

    /// <summary>The ops of a problem that are faults, which is what a question about it could give away.</summary>
    public static string[] FaultOps(ExerciseDefinition exercise) =>
        exercise.Operations.Where(o => Broken(o).Any() || exercise.Cause.Length > 0 && o.Op is not (OperationCatalog.InstallService or Service or OperationCatalog.InstallLabUser))
            .Select(o => o.Op).Distinct().ToArray();

    /// <summary>
    /// "What was behind it?" for a problem the learner has submitted, built from the steps that broke it. The wrong
    /// answers are general statements, never another problem's solution.
    /// </summary>
    public static Question? Recall(string attemptId, ExerciseDefinition exercise, Random random)
    {
        var broken = exercise.Operations.SelectMany(Broken).Distinct().ToArray();
        if (broken.Length == 0 && exercise.Cause.Length == 0) return null;
        // A problem that states its own cause needs nothing in the table above.
        var answer = exercise.Cause.Length > 0 ? new Cause("", "service", exercise.Cause) : Causes.First(c => c.Key == broken[0]);
        var wrong = Causes.Where(c => !broken.Contains(c.Key)).OrderBy(c => c.Family == answer.Family ? 0 : 1)
            .ThenBy(_ => random.Next()).Take(3).Select(c => c.Text).ToArray();
        return new Question("recall." + attemptId, exercise.Skills[0], exercise.Difficulty,
            $"Think back to \"{exercise.Title}\". Which of these was {(broken.Length > 1 ? "one of the causes" : "the cause")}?",
            answer.Text, wrong, exercise.RootCause, FaultOps(exercise), Hint: exercise.Hints[0]) { Os = exercise.Os };
    }
}
