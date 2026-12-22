using System.Text;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Ai;

/// <summary>One thing looked up for a question. Label is what the learner is shown.</summary>
public sealed record Record(string Label, string Text);

/// <summary>
/// The lab partner's knowledge of the app. Only what a question seems to be about is looked up, by the words in
/// it, so a small local model is not handed the whole database. No record here holds an API key, a root cause,
/// checks, objectives or hints.
/// </summary>
public sealed partial class Knowledge(Store store, ExerciseLibrary library, JobLog jobs, VmwareLabs labs, IVmrun vmrun,
    Provisioner provisioner)
{
    private const int GuideTopics = 2;
    private const int Longest = 1800;

    private static readonly (string Title, string[] Words, string Text)[] Guide = ReadGuide();

    [GeneratedRegex(@"[a-z0-9]+(?:-[a-z0-9]+)*")]
    private static partial Regex Word();

    /// <param name="personal">False when records about the learner must stay on this computer.</param>
    public async Task<Record[]> LookUpAsync(string question, string? appearance, bool personal, CancellationToken cancel)
    {
        var words = Word().Matches(question.ToLowerInvariant()).Select(m => m.Value).ToHashSet();
        var records = Guide
            .Select(topic => (topic, score: topic.Words.Count(w => words.Contains(w))))
            .Where(t => t.score > 0).OrderByDescending(t => t.score).Take(GuideTopics)
            .Select(t => new Record($"Guide: {t.topic.Title}", t.topic.Text)).ToList();
        if (!personal) return [.. records];

        bool About(string list) => list.Split(' ').Any(words.Contains);
        if (About("skill skills level xp streak progress weak weakest strong strongest achievement achievements recommend next practice practiced improve"))
            records.Add(new("Your skills and progress", Progress()));
        if (About("problem problems exercise exercises solved unsolved available try next recommend list many"))
            records.Add(new("The problem list", Problems()));
        if (About("vm vms lab labs machine machines snapshot baseline running restore ssh server"))
            records.Add(new("Your lab VMs", await VmsAsync(cancel)));
        if (About("activity running happening job jobs download downloading failed failure finished error background"))
            records.Add(new("Recent activity", Activity()));
        if (About("setting settings model ai endpoint limit limits idle automatic theme accent appearance configured"))
            records.Add(new("Your settings", Settings(appearance)));
        return [.. records.Select(r => r with { Text = r.Text.Length > Longest ? r.Text[..Longest] : r.Text })];
    }

    private string Progress()
    {
        var d = Scoring.Dashboard(store.Attempts(), library, DateTimeOffset.UtcNow);
        var text = new StringBuilder($"Level {d.Level}, {d.Xp} XP. {d.Resolved} problems solved, {d.Completed} attempts submitted. " +
                                     $"Day streak {d.StreakDays}, {d.MinutesPracticed} minutes practiced.\n");
        foreach (var s in d.Skills)
            text.AppendLine($"Skill {s.Skill}: {s.Proficiency} of 100, {s.Resolved} solved of {s.Attempts} attempts, {s.Hints} hints.");
        if (d.Skills.Length == 0) text.AppendLine("No skills measured yet: they come from submitted problems.");
        var earned = d.Achievements.Where(a => a.Earned).Select(a => a.Title).ToArray();
        text.AppendLine($"Achievements earned: {(earned.Length == 0 ? "none" : string.Join(", ", earned))}.");
        if (d.Next is { } next) text.AppendLine($"Suggested next: {next.Title}. {next.Reason}");
        return text.ToString();
    }

    private string Problems()
    {
        var attempts = store.Attempts().ToLookup(a => a.ExerciseId);
        var text = new StringBuilder();
        foreach (var e in library.All.OrderBy(e => e.Difficulty).ThenBy(e => e.Title))
        {
            var mine = attempts[e.Id].ToList();
            var state = mine.Any(a => a.Resolved) ? $"solved, best score {mine.Max(a => a.Score)}"
                : mine.Any(a => a.Status is "active" or "paused") ? "open now" : mine.Count > 0 ? "tried, not solved" : "not tried";
            text.AppendLine($"{e.Title} ({e.Category}, difficulty {e.Difficulty} of 4): {state}.");
        }
        return text.ToString();
    }

    private async Task<string> VmsAsync(CancellationToken cancel)
    {
        var registered = store.Labs();
        if (registered.Count == 0) return "No lab VM is registered. Problems can run on the built-in simulated server.";
        var text = new StringBuilder();
        foreach (var lab in registered)
        {
            string state;
            if (!vmrun.Available) state = "state unknown, VMware was not found";
            else
                try
                {
                    state = (await labs.IsRunningAsync(lab.VmxPath, cancel) ? "running" : "off") +
                            ((await labs.ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(VmwareLabs.Snapshot)
                                ? ", baseline snapshot exists" : ", no baseline snapshot yet");
                }
                catch (LabException) { state = "state could not be read"; }
            var open = store.Attempts().Count(a => a.LabId == lab.Id && a.Status == "active");
            var dirty = store.Attempts().Any(a => a.LabId == lab.Id && a.NeedsRestore);
            text.AppendLine($"{lab.Name}: {state}, {open} open problems{(dirty ? ", waiting to be restored" : "")}.");
        }
        return text.ToString();
    }

    private string Activity()
    {
        // Titles and outcomes only: a job's steps and errors can name the fault it was setting up.
        var text = new StringBuilder();
        foreach (var job in jobs.List().Where(j => j.Title != "AI is helping you").Take(8))
            text.AppendLine($"{job.StartedAt.ToLocalTime():ddd d MMM HH:mm}: {job.Title}. " +
                            (job.EndedAt is null ? "Still running." : job.Error.Length > 0 ? "Failed; Activity has the reason." : "Finished."));
        return text.Length == 0 ? "Nothing is running and nothing recent is recorded." : text.ToString();
    }

    private string Settings(string? appearance)
    {
        // The API key is deliberately never read into a record.
        var ai = store.AiSettings();
        var idle = store.VmIdle();
        var auto = provisioner.Settings();
        var text = new StringBuilder($"AI server {new Uri(ai.Endpoint).GetLeftPart(UriPartial.Authority)}, " +
                                     $"model {(ai.Model.Length > 0 ? ai.Model : "chosen automatically")}.\n");
        text.AppendLine(idle.Enabled ? $"Idle VMs are shut down after {idle.Minutes} minutes." : "Idle VM shutdown is off.");
        text.AppendLine($"Automatic VM creation is {(auto.Enabled ? "on" : "off")}.");
        if (!string.IsNullOrWhiteSpace(appearance)) text.AppendLine($"Appearance: {(appearance.Length > 400 ? appearance[..400] : appearance)}");
        return text.ToString();
    }

    private static (string, string[], string)[] ReadGuide()
    {
        using var stream = typeof(Knowledge).Assembly.GetManifestResourceStream("VeyraLabs.Api.Ai.Guide.md")
                           ?? throw new InvalidOperationException("The lab partner's guide is missing from the build.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().ReplaceLineEndings("\n").Split("\n## ").Skip(1).Select(block =>
        {
            var lines = block.Split('\n', 3);
            return (lines[0].Trim(), lines[1]["Words:".Length..].Split(' ', StringSplitOptions.RemoveEmptyEntries), lines[2].Trim());
        }).ToArray();
    }
}
