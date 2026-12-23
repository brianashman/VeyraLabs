using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Tests;

/// <summary>
/// What the hardening, backup and monitoring projects accept and refuse. Each project starts unmet and its reference
/// build passes in <see cref="ProjectTests"/>; these build it another way, or leave something out.
/// </summary>
public sealed class GuidedProjectTests
{
    private const string Leaver = "project-offboard-leaver", Server = "project-harden-inventory", Healing = "project-self-healing";

    private static (SimulatedLab Lab, ExerciseDefinition Project, SimCommands Shell) Start(string id, int seed = 1)
    {
        var project = ExerciseLibrary.Instantiate(new ExerciseLibrary().Find(id)!, seed);
        var lab = new SimulatedLab();
        foreach (var step in project.Operations) lab.Machine.Apply(step);
        return (lab, project, new SimCommands(lab.Machine));
    }

    private static async Task<string[]> Unmet(SimulatedLab lab, ExerciseDefinition project)
    {
        var probes = project.Checks.Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        return project.Checks.Where((_, i) => !probes[i].Passes(outputs[i])).Select(c => c.Id).Order().ToArray();
    }

    private static void Run(SimCommands shell, params string[] lines)
    {
        foreach (var line in lines)
        {
            var result = shell.Run(line);
            Assert.True(result.Code == 0, $"{line}: {result.Error}");
        }
    }

    private static void Write(SimCommands shell, string path, string text) => Assert.Null(shell.Write(path, text, "root"));

    private static string Port(ExerciseDefinition project) => project.Checks.Select(c => c.Args.GetValueOrDefault("port")).First(p => p is not null)!;

    // ---- offboarding ----------------------------------------------------------------------------------------------

    [Fact]
    public async Task Expiring_with_usermod_and_closing_the_folder_with_chmod_o_counts_as_much()
    {
        var (lab, project, shell) = Start(Leaver);
        Run(shell, "sudo usermod -e 1 priya", "sudo gpasswd -d priya reports", "sudo chmod o-rwx /srv/reports");
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task A_locked_password_or_a_folder_without_setgid_is_not_accepted()
    {
        var (lab, project, shell) = Start(Leaver);
        Run(shell, "sudo passwd -l priya", "sudo gpasswd -d priya reports", "sudo chmod 00770 /srv/reports");
        Assert.Equal(["expired", "setgid"], await Unmet(lab, project));
    }

    [Fact]
    public async Task A_three_digit_mode_keeps_the_setgid_bit_as_on_ubuntu()
    {
        var (lab, project, shell) = Start(Leaver);
        Run(shell, "sudo chage -E 0 priya", "sudo gpasswd -d priya reports", "sudo chmod 770 /srv/reports");
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task Expiring_the_wrong_person_is_noticed()
    {
        var (lab, project, shell) = Start(Leaver);
        Run(shell, "sudo chage -E 0 sam", "sudo gpasswd -d priya reports", "sudo chmod 2770 /srv/reports");
        Assert.Equal(["expired", "sam"], await Unmet(lab, project));
    }

    // ---- hardening ------------------------------------------------------------------------------------------------

    private static void Services(SimCommands shell, string mode = "640") => Run(shell,
        "sudo systemctl disable --now inventory-legacy", $"sudo chmod {mode} /etc/veyralab/inventory.conf", "sudo systemctl start veyra-inventory");

    private static void Firewall(SimCommands shell, string rules)
    {
        Write(shell, "/etc/nftables.conf", rules);
        Run(shell, "sudo systemctl enable nftables", "sudo systemctl restart nftables");
    }

    [Theory]
    [InlineData("accept", "")]
    [InlineData("drop", "accept")]
    [InlineData("drop", "tcp dport 1-9999 accept")]
    [InlineData("drop", "tcp dport { 22, 80 } accept")]
    [InlineData("drop", "ct state new accept")]
    [InlineData("drop", "ip saddr 10.0.0.0/8 accept")]
    [InlineData("drop", "udp dport 53 accept")]
    public async Task A_firewall_that_lets_more_than_ssh_in_is_not_accepted(string policy, string extra)
    {
        var (lab, project, shell) = Start(Server);
        Services(shell);
        Firewall(shell, ProjectTests.DefaultDrop(extra, policy));
        Assert.Equal(["firewall"], await Unmet(lab, project));
    }

    [Fact]
    public async Task Opening_the_api_port_to_the_network_is_not_accepted()
    {
        for (var seed = 1; seed <= 3; seed++)
        {
            var (lab, project, shell) = Start(Server, seed);
            Services(shell);
            Firewall(shell, ProjectTests.DefaultDrop($"tcp dport {Port(project)} accept"));
            Assert.Equal(["firewall"], await Unmet(lab, project));
        }
    }

    [Fact]
    public async Task Forgetting_loopback_or_hiding_the_settings_from_the_service_is_not_accepted()
    {
        var (lab, project, shell) = Start(Server);
        Services(shell, "600");
        Firewall(shell, ProjectTests.DefaultDrop(loopback: ""));
        Assert.Equal(["health", "readable", "running"], await Unmet(lab, project));
    }

    [Fact]
    public async Task Rules_loaded_but_not_saved_or_not_loaded_at_boot_do_not_count()
    {
        var (lab, project, shell) = Start(Server);
        Services(shell);
        Write(shell, "/tmp/rules.nft", ProjectTests.DefaultDrop());
        Run(shell, "sudo nft -f /tmp/rules.nft");
        Assert.Equal(["firewall"], await Unmet(lab, project));

        Write(shell, "/etc/nftables.conf", ProjectTests.DefaultDrop());
        Run(shell, "sudo systemctl restart nftables", "sudo systemctl disable nftables");
        Assert.Equal(["firewall"], await Unmet(lab, project));
    }

    [Fact]
    public async Task A_firewall_for_ipv4_alone_leaves_ipv6_open()
    {
        var (lab, project, shell) = Start(Server);
        Services(shell);
        Firewall(shell, ProjectTests.DefaultDrop().Replace("table inet filter", "table ip filter"));
        Assert.Equal(["firewall"], await Unmet(lab, project));

        // One table for each kind of address is as good as one for both.
        var ip = ProjectTests.DefaultDrop().Replace("table inet filter", "table ip filter");
        Firewall(shell, ip + ip.Replace("#!/usr/sbin/nft -f\n\nflush ruleset\n\n", "").Replace("table ip filter", "table ip6 filter"));
        Assert.Empty(await Unmet(lab, project));
    }

    [Theory]
    [InlineData("\t\tct state vmap { established : accept, related : accept, invalid : drop }\n\t\tiifname \"lo\" accept\n\t\ttcp dport ssh counter accept comment \"admins\"\n")]
    [InlineData("\t\tct state established,related accept\n\t\tiif lo accept\n\t\tmeta l4proto icmp accept\n\t\tjump admin\n\t}\n\tchain admin {\n\t\ttcp dport 22 accept\n")]
    [InlineData("\t\tct state { established, related } accept\n\t\tiif \"lo\" accept\n\t\tip saddr 10.66.0.0/16 tcp dport 22 accept\n\t\ttcp dport 22 accept\n")]
    public async Task Other_ways_of_writing_a_default_drop_firewall_are_accepted(string rules)
    {
        var (lab, project, shell) = Start(Server);
        Services(shell);
        Firewall(shell, "#!/usr/sbin/nft -f\nflush ruleset\n\ntable inet lab_fw {\n\tchain input {\n\t\ttype filter hook input priority filter; policy drop;\n" + rules + "\t}\n}\n");
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task Giving_the_settings_to_the_service_account_alone_is_accepted()
    {
        var (lab, project, shell) = Start(Server);
        Run(shell, "sudo systemctl disable --now inventory-legacy", "sudo chown veyrasvc /etc/veyralab/inventory.conf",
            "sudo chmod 600 /etc/veyralab/inventory.conf", "sudo systemctl start veyra-inventory");
        Firewall(shell, ProjectTests.DefaultDrop());
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task A_default_drop_firewall_that_shuts_ssh_out_is_not_accepted()
    {
        var (lab, project, shell) = Start(Server);
        Services(shell);
        Firewall(shell, ProjectTests.DefaultDrop().Replace("tcp dport 22 accept", "tcp dport 2222 accept"));
        Assert.Equal(["firewall"], await Unmet(lab, project));
    }

    // ---- site backups -------------------------------------------------------------------------------------------

    private const string OnlyOneCopy = "#!/bin/sh\ncp /srv/www/index.html /var/backups/site/index.html\n";
    // Copies the new page first, so the "previous" copy is never older than the current one.
    private const string WrongOrder = "#!/bin/sh\ncp /srv/www/index.html /var/backups/site/index.html\ncp /var/backups/site/index.html /var/backups/site/index.previous.html\n";
    private const string StopsOnFirstRun = "#!/bin/sh\nset -e\ncp /var/backups/site/index.html /var/backups/site/index.previous.html\ncp /srv/www/index.html /var/backups/site/index.html\n";
    private const string Moves = "#!/bin/bash\nmv -f /var/backups/site/index.html /var/backups/site/index.previous.html\ncp /srv/www/index.html /var/backups/site/index.html\n";

    private static async Task<string[]> WithBackup(string id, string script)
    {
        var (lab, project, shell) = Start(id);
        var built = new SimulatedLab();
        built.Machine.Import(lab.Machine.Export());
        // The reference build, then the learner's own script in place of the reference one.
        ProjectTests.BuildFor(built, project);
        Write(new SimCommands(built.Machine), "/usr/local/bin/backup-site.sh", script);
        return await Unmet(built, project);
    }

    [Theory]
    [InlineData("project-site-with-backups", OnlyOneCopy)]
    [InlineData("project-site-with-backups", WrongOrder)]
    [InlineData("project-site-recovery", OnlyOneCopy)]
    [InlineData("project-site-recovery", WrongOrder)]
    public async Task A_job_that_keeps_no_earlier_copy_is_not_accepted(string id, string script) =>
        Assert.Equal(["previous"], await WithBackup(id, script));

    [Fact]
    public async Task A_job_that_stops_when_there_is_no_copy_yet_fails_its_first_night() =>
        Assert.Equal(["copies", "previous"], await WithBackup("project-site-with-backups", StopsOnFirstRun));

    [Fact]
    public async Task Moving_the_copy_aside_is_as_good_as_copying_it() =>
        Assert.Empty(await WithBackup("project-site-recovery", Moves));

    [Fact]
    public async Task Restoring_the_page_without_fixing_the_address_is_not_enough()
    {
        var (lab, project, shell) = Start("project-site-recovery");
        Run(shell, "sudo cp /srv/incoming/index.html /srv/www/index.html");
        Assert.Contains("served", await Unmet(lab, project));
    }

    [Fact]
    public async Task Moving_the_good_copy_instead_of_copying_it_is_noticed()
    {
        var (lab, project, shell) = Start("project-site-recovery");
        ProjectTests.BuildFor(lab, project);
        Run(shell, "sudo rm /srv/incoming/index.html");
        Assert.Equal(["kept"], await Unmet(lab, project));
    }

    // ---- monitoring ---------------------------------------------------------------------------------------------

    [Fact]
    public async Task A_check_that_always_says_200_or_a_restart_only_after_success_is_not_accepted()
    {
        var (lab, project, shell) = Start(Healing);
        ProjectTests.BuildFor(lab, project);
        Write(shell, "/usr/local/bin/health.sh", "#!/bin/sh\necho 200 >> /var/log/health/status-page.log\n");
        Run(shell, "sudo sed -i 's/^Restart=on-failure$/Restart=on-success/' /etc/systemd/system/status-page.service", "sudo systemctl daemon-reload");
        Assert.Equal(["honest", "recovers"], await Unmet(lab, project));
    }

    [Theory]
    [InlineData("always")]
    [InlineData("on-abnormal")]
    [InlineData("on-abort")]
    public async Task Any_restart_that_covers_a_killed_process_is_accepted(string restart)
    {
        var (lab, project, shell) = Start(Healing);
        ProjectTests.BuildFor(lab, project);
        Run(shell, $"sudo sed -i 's/^Restart=on-failure$/Restart={restart}/' /etc/systemd/system/status-page.service", "sudo systemctl daemon-reload");
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task A_restart_that_waits_longer_than_five_seconds_is_not_accepted()
    {
        var (lab, project, shell) = Start(Healing);
        ProjectTests.BuildFor(lab, project);
        Run(shell, "sudo sed -i 's/^Restart=on-failure$/Restart=on-failure\\nRestartSec=10/' /etc/systemd/system/status-page.service", "sudo systemctl daemon-reload");
        Assert.Equal(["recovers"], await Unmet(lab, project));
        Run(shell, "sudo sed -i 's/^RestartSec=10$/RestartSec=2s 500ms/' /etc/systemd/system/status-page.service", "sudo systemctl daemon-reload");
        Assert.Empty(await Unmet(lab, project));
    }

    [Fact]
    public async Task A_check_as_root_or_a_timer_that_never_fires_is_not_accepted()
    {
        var (lab, project, shell) = Start(Healing);
        ProjectTests.BuildFor(lab, project);
        Write(shell, "/etc/systemd/system/health-check.service", "[Service]\nType=oneshot\nExecStart=/usr/local/bin/health.sh\n");
        Write(shell, "/etc/systemd/system/health-check.timer", "[Timer]\nOnUnitActiveSec=1min\n\n[Install]\nWantedBy=timers.target\n");
        Run(shell, "sudo systemctl daemon-reload");
        Assert.Equal(["account", "often"], await Unmet(lab, project));
    }

    [Theory]
    [InlineData("OnCalendar=minutely", true)]
    [InlineData("OnCalendar=*:0/5", true)]
    [InlineData("OnCalendar=*-*-* *:00/2:00", true)]
    [InlineData("OnCalendar=*-*-* *:*:00", true)]
    [InlineData("OnBootSec=1min\nOnUnitActiveSec=2min", true)]
    [InlineData("OnActiveSec=10\nOnUnitActiveSec=4m 30s", true)]
    [InlineData("OnBootSec=30s\nOnUnitInactiveSec=300", true)]
    [InlineData("OnUnitActiveSec=90", false)]
    [InlineData("OnCalendar=hourly", false)]
    [InlineData("OnCalendar=*:0/30", false)]
    [InlineData("OnBootSec=1min\nOnUnitActiveSec=10min", false)]
    [InlineData("OnBootSec=1min", false)]
    [InlineData("# OnCalendar=minutely\nOnCalendar=daily", false)]
    public void Only_a_timer_that_fires_every_few_minutes_counts(string setting, bool often) =>
        Assert.Equal(often, CheckCatalog.FiresOften($"[Timer]\n{setting}\n"));
}
