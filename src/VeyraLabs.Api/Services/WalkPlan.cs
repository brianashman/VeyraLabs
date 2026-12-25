using System.Text;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Services;

/// <summary>
/// One command of a walkthrough. Kind is "look" (read only), "change" (from the tested solution) or "confirm". Why and
/// Reading are the application's own words, which stand whenever a model's cannot be used.
/// </summary>
public sealed record WalkStep(string Kind, string Command, string Why, string Reading);

/// <summary>
/// Turns a problem into steps, with nothing written by hand for each one. Every change is a command of the tested
/// solution, in its order. The read-only looks around them are worked out from what those commands touch and from what
/// the checks test.
/// </summary>
public static class WalkPlan
{
    public static WalkStep[] For(ExerciseDefinition exercise)
    {
        // A composed exercise saved without a solution gets the one its own operations call for.
        var solution = exercise.Solution.Length > 0 ? exercise.Solution
            : exercise.Os == "linux" ? FaultCatalog.RepairCommands(exercise.Operations) : [];
        if (solution.Length == 0) return [];
        var steps = new List<WalkStep>();
        var seen = new HashSet<string>();
        void Look(WalkStep? step)
        {
            // The same look with and without sudo shows the same thing.
            if (step is not null && seen.Add(step.Command.StartsWith("sudo ") ? step.Command[5..] : step.Command)) steps.Add(step);
        }

        var symptoms = exercise.Checks.Where(c => !c.Collateral).Select(c => Symptom(exercise, c)).OfType<WalkStep>()
            .DistinctBy(s => s.Command).Take(2).ToArray();
        foreach (var symptom in symptoms) Look(symptom);
        if (exercise.Operations[0].Op == "install_service")
            Look(new("look", "journalctl -u veyra-inventory -n 12", "Read what the service wrote when things went wrong.",
                "Look for the first line that reports an error, and what it names."));

        foreach (var command in solution.SelectMany(Split))
        {
            Look(Before(command));
            steps.Add(Change(command));
        }

        // The same looks again, so that the difference the fix made is on screen.
        foreach (var symptom in symptoms)
            steps.Add(symptom with { Kind = "confirm", Why = "Look again, to see that the symptom has gone.", Reading = "Compare this with the first time it was run." });
        if (symptoms.Length == 0 && Before(solution.SelectMany(Split).Last()) is { } last)
            steps.Add(last with { Kind = "confirm", Why = "Look again, to see what changed.", Reading = "Compare this with the first time it was run." });
        return [.. steps];
    }

    /// <summary>A line of shell at each top-level "&amp;&amp;" and ";", leaving quoted text and pipelines whole.</summary>
    public static IEnumerable<string> Split(string line)
    {
        var part = new StringBuilder();
        var quote = '\0';
        for (var i = 0; i < line.Length; i++)
        {
            var c = line[i];
            if (quote != '\0')
            {
                if (c == quote) quote = '\0';
            }
            else if (c is '\'' or '"') quote = c;
            else if (c == ';' || (c == '&' && i + 1 < line.Length && line[i + 1] == '&'))
            {
                if (part.ToString().Trim() is { Length: > 0 } done) yield return done;
                part.Clear();
                if (c == '&') i++;
                continue;
            }
            part.Append(c);
        }
        if (part.ToString().Trim() is { Length: > 0 } rest) yield return rest;
    }

    private static WalkStep? Symptom(ExerciseDefinition exercise, CheckSpec check)
    {
        string Arg(string name, string otherwise = "") => check.Args.GetValueOrDefault(name, otherwise);
        var user = Arg("user");
        (string Command, string Why, string Reading)? look = check.Type switch
        {
            "service_active" => ("systemctl status veyra-inventory", "See what state the service is in.",
                "Active says whether it is running. A failed state comes with the result it ended on."),
            "service_enabled" => ("systemctl is-enabled veyra-inventory", "See whether the service would start after a reboot.",
                "enabled starts at boot, disabled does not."),
            "http_health" => ($"curl -i http://127.0.0.1:{Arg("port")}/health", "Try the service the way somebody using it would.",
                "A 200 status is healthy. No connection and an error status point to different causes."),
            "name_resolves_locally" => ("getent hosts db.veyra.internal", "See which address the database name turns into on this machine.",
                "This database runs on this server, so the name should give an address of this server."),
            "user_can_read" => ($"sudo -u {user} cat /srv/reports/summary.txt", $"Try to read the report as {user}.",
                "Permission denied means this account is being refused."),
            "user_can_write" or "folder_setgid" or "folder_private" => ("ls -ld /srv/reports", "Look at the shared folder itself.",
                "Read the owner, the group and the mode together."),
            "report_editable" => ("sudo ls -l /srv/reports", "Look at the files in the shared folder.",
                "Each file has its own group and mode, apart from the folder's."),
            "backup_runs" or "backup_current" or "backup_job_current" => ("systemctl status veyra-backup.service", "See how the last backup run went.",
                "A failed run says so here, with the result it ended on."),
            "timer_enabled" or "timer_active" or "timer_nightly" => ("systemctl list-timers", "See what is scheduled and when it next runs.",
                "A timer that is missing from the list, or far away, is not doing its job."),
            "backup_not_writable_by_all" => ("sudo ls -ld /var/backups/veyra", "See who may write where the backups are kept.",
                "The last three letters of the mode apply to everyone else."),
            "config_private" => ("ls -l /etc/veyralab/inventory.conf", "See who may read the settings file, which holds a token.",
                "The last three letters of the mode apply to everyone else."),
            "port_open_at_boot" => ("sudo nft list ruleset", "See the firewall rules in force.", "Look for the rule that names the service's port."),
            "user_unlocked" => ("sudo passwd -S labuser", "See whether the account's password is locked.", "The second field is L when it is locked."),
            "user_not_expired" => ("sudo chage -l labuser", "See the account's expiry dates.", "An expiry date in the past stops the account."),
            "user_shell_bash" => ("getent passwd labuser", "See how the account is set up.", "The last field is the program run when it signs in."),
            "lab_user_in_group" => ("id labuser", "See which groups the account belongs to.", "The groups listed are all the account has."),
            "runaway_calm" or "runaway_calm_at_boot" => ("ps aux --sort=-%cpu", "See what is using the processor.", "The busiest process is at the top."),
            "report_written" or "report_account" => ("systemctl status veyra-report", "See how the report job last ran.",
                "A failed run says so here."),
            "collector_space_freed" => ("df -h", "See which filesystem is full.", "Use% near 100 is the one in trouble."),
            "shop_has_inodes" or "shop_checkout_runs" => ("df -i", "Space is not the only thing a filesystem runs out of. Count its inodes.",
                "IUse% at 100 means no new files can be made, however much space is free."),
            _ => null,
        };
        return look is { } l ? new("look", l.Command, l.Why, l.Reading) : null;
    }

    private static string[] Words(string command) => command.Split(' ', StringSplitOptions.RemoveEmptyEntries);

    /// <summary>A read-only command that shows what a change is about to touch.</summary>
    private static WalkStep? Before(string command)
    {
        var words = Words(command).SkipWhile(w => w == "sudo").ToArray();
        if (words.Length < 2) return null;
        var paths = words.Skip(1).Where(w => w.StartsWith('/') && !w.Contains('*')).ToArray();
        var last = words[^1].Trim('\'', '"');
        static WalkStep Look(string run, string why, string reading) => new("look", run, why, reading);
        switch (words[0])
        {
            case "chmod" or "chown" or "chgrp" when paths.Length > 0:
                return Look($"sudo ls -ld {string.Join(' ', paths)}", "Check the owner, group and mode before changing them.",
                    "The mode reads as owner, group, then everyone else.");
            case "sed" or "tee" or "nano" when last.StartsWith('/'):
                return Look($"sudo cat {last}", "Read the file before editing it.", "Find the line that does not say what it should.");
            case "usermod" or "gpasswd" or "passwd" or "chage":
                var name = words.Last(w => !w.StartsWith('-') && w != "-1");
                if (words[0] == "gpasswd") name = words[^2];
                return words[0] == "chage" ? Look($"sudo chage -l {name}", "See the account's expiry dates.", "An expiry date in the past stops the account.")
                    : words.Contains("-U") || (words[0] == "passwd" && words.Contains("-u"))
                        ? Look($"sudo passwd -S {name}", "See whether the password is locked.", "The second field is L when it is locked.")
                        : words.Contains("-s") || words.Contains("-e") ? Look($"getent passwd {name}", "See how the account is set up.", "The last field is its shell.")
                        : Look($"id {name}", $"See which groups {name} belongs to.", "The groups listed are all the account has.");
            case "systemctl" when words[1] is "start" or "restart" or "enable" or "disable" && !last.StartsWith('-') && words.Length > 2:
                return Look($"systemctl status {last}", $"See what state {last} is in first.", "Loaded says whether it starts at boot, Active whether it runs now.");
            case "rm" when paths.Length > 0:
                return Look("df -h", "See how full each filesystem is before removing anything.", "Use% near 100 is the one in trouble.");
            default: return null;
        }
    }

    private static WalkStep Change(string command)
    {
        var words = Words(command).SkipWhile(w => w == "sudo").ToArray();
        var last = words[^1].Trim('\'', '"');
        var why = words[0] switch
        {
            "chmod" => $"Change who may use {last}.",
            "chown" => $"Give {last} the right owner.",
            "chgrp" => $"Give {last} the right group.",
            "sed" => $"Correct the text of {last}.",
            "usermod" or "gpasswd" or "passwd" or "chage" => "Correct the account.",
            "systemctl" when words[1] == "daemon-reload" => "Tell systemd to read its unit files again.",
            "systemctl" => $"Change the state of {last} with systemctl {words[1]}.",
            "rm" or "find" => "Remove what should not be there.",
            _ => "Apply the next step of the fix.",
        };
        return new("change", command, why, "Commands that change something often print nothing when they work.");
    }
}
