using System.Text.RegularExpressions;

namespace VeyraLabs.Api.Ai;

/// <summary>
/// What somebody asked to practise, in terms the app can act on. <see cref="System"/> is empty and
/// <see cref="Difficulty"/> 0 when the words did not say.
/// </summary>
public sealed record LabWish(string System, string[] Topics, int Difficulty, bool Several, bool Unsupported)
{
    public static readonly LabWish Anything = new("", [], 0, false, false);
}

/// <summary>One subject a lab can be about. Words are what the app itself recognises, with or without a model.</summary>
public sealed record LabTopic(string Id, string Name, string About, string Words);

public static class LabWishes
{
    public const int MaximumTopics = 2;

    public static readonly LabTopic[] Topics =
    [
        new("services", "Services", "a service or app that is down, failing or will not start",
            @"services?\b|daemon|systemd|\bapi\b|\bapp\b|outage|is down|won'?t start|will not start|crash"),
        new("boot", "After a restart", "something that breaks or does not come back after a reboot",
            @"reboot|restart(s|ed)?\b|\bboot|start ?up"),
        new("network", "Networking and names", "ports, DNS, hostnames, addresses, connecting, remoting",
            @"network|\bdns\b|hostname|hosts file|\bports?\b|connect|unreachable|\bip\b|resolv|remoting"),
        new("firewall", "Firewall", "a firewall blocking traffic",
            @"firewall|nftables|iptables|\bufw\b|zones?\b"),
        new("permissions", "File permissions", "file and folder permissions and ownership",
            @"permission|chmod|chown|ownership|access denied|\bacl\b|ntfs"),
        new("shared-folder", "Shared folders", "a team's shared folder or file share",
            @"shar(e|ed|ing)\b|team folder|\bsmb\b|samba|colleagues?"),
        new("accounts", "User accounts", "a user who cannot sign in: passwords, locked or expired accounts, groups",
            @"accounts?\b|log ?in|sign ?in|password|locked out|\busers?\b|onboard"),
        new("sudo", "Sudo rights", "what somebody may run as administrator",
            @"\bsudo|privilege|root access|least privilege"),
        new("jobs", "Backups and scheduled jobs", "backups, timers, cron, scheduled tasks and scripts",
            @"backup|\bcron|schedul|timers?\b|nightly|\bjobs?\b|script"),
        new("disk", "Disks and storage", "a full disk, volumes, running out of space",
            @"\bdisks?\b|storage|space|volume|\blvm\b|inode|filesystem|\bfull\b"),
        new("performance", "A slow server", "a slow or overloaded server",
            @"\bslow|performance|\bcpu\b|runaway|overload|high load|sluggish"),
        new("web", "Web servers", "a web page, website, web server or proxy",
            @"web ?(site|server|page)?s?\b|nginx|apache|httpd|\biis\b|\bproxy|certificate|\bhttp|intranet"),
        new("security", "Security hardening", "tightening something that is exposed or too open, audits",
            @"secur|harden|exposed|\bleak|audit|secrets?\b|breach|too open"),
        new("selinux", "SELinux", "SELinux contexts, booleans and denials",
            @"se ?linux|\bavc\b|context label"),
        new("packages", "Installing packages", "a package that will not install, repositories",
            @"packages?\b|\bdnf\b|\byum\b|\brepo(sitor(y|ies))?\b|install(ing)? software|\bapt\b"),
    ];

    public static LabTopic? Topic(string id) => Topics.FirstOrDefault(t => t.Id == id);

    private static readonly (string Words, string System)[] Systems =
    [
        (@"windows|powershell|server 20\d\d|\biis\b|\bntfs\b", OperatingSystems.Windows),
        (@"rocky|\brhel\b|red ?hat|alma ?linux|fedora|cent ?os|se ?linux|firewalld|\bdnf\b", OperatingSystems.Rocky),
        (@"ubuntu|debian|\blinux\b", OperatingSystems.Linux),
    ];

    // Hardest first, so that "very hard" is not read as "hard".
    private static readonly (string Words, int Level)[] Levels =
    [
        (@"hardest|very (hard|difficult)|really (hard|difficult)|expert|brutal|nightmare|insane|impossible", 4),
        (@"\bhard(er)?\b|difficult|tricky|challeng|advanced|tough", 3),
        (@"medium|intermediate|moderate|normal difficulty", 2),
        (@"\beas(y|ier)\b|beginner|simple|gentle|new to|first time|starter|warm ?up", 1),
    ];

    private const string SeveralWords = @"several|multiple|a few|more than one|two (faults|problems|things)|three|monday|bad (day|morning|week)|everything (is )?(broken|wrong)|chaos|real world|realistic";

    // Things people reasonably ask for that no lab here holds.
    private const string Missing =
        @"kubernetes|\bk8s\b|docker|containers?\b|mysql|postgres|mongo|active directory|domain controller|\baws\b|azure|\bcloud\b|terraform|ansible|\bgit\b|cisco|router|switch config|\bvpn\b|\bemail\b|exchange server|printer|wi-?fi|mac ?os";

    private static bool Says(string text, string words) => Regex.IsMatch(text, words, RegexOptions.IgnoreCase);

    /// <summary>The app's own reading, from the words alone. It is what stands when no model can be asked.</summary>
    public static LabWish FromWords(string text)
    {
        var topics = Topics.Where(t => Says(text, t.Words)).Select(t => t.Id).ToList();
        // A narrower subject speaks for the broad one its words also match.
        if (topics.Contains("shared-folder")) topics.Remove("accounts");
        if (topics.Contains("web") || topics.Contains("boot") || topics.Count > 1) topics.Remove("services");
        if (topics.Contains("selinux")) topics.Remove("security");
        return new LabWish(
            Systems.FirstOrDefault(s => Says(text, s.Words)).System ?? "",
            topics.Take(MaximumTopics).ToArray(),
            Levels.FirstOrDefault(l => Says(text, l.Words)).Level,
            Says(text, SeveralWords),
            Says(text, Missing));
    }

    /// <summary>
    /// The model's reading, corrected by what the words plainly say. A named system or level is not open to
    /// interpretation; subjects are taken from the words when they name any, and from the model when they do not.
    /// </summary>
    public static LabWish Merge(LabWish words, LabWish model) => new(
        words.System.Length > 0 ? words.System : model.System,
        words.Topics.Length > 0 ? words.Topics : model.Topics,
        words.Difficulty > 0 ? words.Difficulty : model.Difficulty,
        words.Several || model.Several,
        words.Unsupported || (model.Unsupported && words.Topics.Length == 0));
}
