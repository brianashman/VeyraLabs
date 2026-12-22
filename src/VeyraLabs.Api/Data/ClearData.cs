using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Data;

/// <summary>One part of what VeyraLabs keeps. Optional parts can be kept when the rest is deleted.</summary>
public sealed record DataPart(string Id, string Label, string Detail, long Bytes, bool Optional, bool Default);

public sealed record DataSummary(string Folder, DataPart[] Parts, string[] Warnings, string Blocker, string Phrase);

public sealed record ClearRequest(string Phrase, bool Image = false, bool Key = false);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(DataSummary))]
[JsonSerializable(typeof(ClearRequest))]
public sealed partial class DataJson : JsonSerializerContext;

/// <summary>
/// Sizes and deletes VeyraLabs' own data. Only files the app is known to write are touched, because the data
/// folder can be any folder. VMs, snapshots and AI models belong to other programs and are never touched.
/// </summary>
public sealed partial class DataCleaner(string folder, Store store, ExerciseLibrary library, AttemptService attempts,
    CaseStore cases, VmwareLabs labs, TerminalRegistry terminals, JobLog jobs)
{
    public const string Phrase = "delete my data";

    private readonly SemaphoreSlim _gate = new(1, 1);

    [GeneratedRegex(@"^[0-9a-f]{32}(\.json|\.logs\.json\.gz|\.shift\.json)$")]
    private static partial Regex CaseFileName();

    private IEnumerable<string> Existing(params string[] relative) =>
        relative.Select(r => Path.Combine(folder, r)).Where(File.Exists);

    private IEnumerable<string> Database => Existing("veyralabs.db", "veyralabs.db-wal", "veyralabs.db-shm");
    private IEnumerable<string> VmSettings => Existing("auto-vm.json");
    private IEnumerable<string> Image => Existing(Path.Combine("images", UbuntuImage.FileName), Path.Combine("images", UbuntuImage.FileName + ".part"));
    private IEnumerable<string> Key => Existing(Path.Combine("ssh", "veyralabs_ed25519"), Path.Combine("ssh", "veyralabs_ed25519.pub"));

    private IEnumerable<string> Investigations
    {
        get
        {
            var directory = Path.Combine(folder, "investigations");
            return Directory.Exists(directory)
                ? Directory.EnumerateFiles(directory).Where(f => CaseFileName().IsMatch(Path.GetFileName(f)))
                : [];
        }
    }

    private static long Size(IEnumerable<string> files) => files.Sum(f => new FileInfo(f) is { Exists: true } info ? info.Length : 0);

    private static string Count(int n, string one, string? many = null) => $"{n} {(n == 1 ? one : many ?? one + "s")}";

    public DataSummary Summary()
    {
        var all = store.Attempts();
        var parts = new List<DataPart>
        {
            new("history", "Progress, history and settings",
                $"{Count(all.Count, "attempt")}, {Count(store.QuestionAnswers().Count, "answered question")}, {Count(store.LessonRuns().Count, "lesson check")}, skills and XP, {Count(store.CustomExercises().Count, "problem you made", "problems you made")}, " +
                $"{Count(store.ChatSessions().Count, "Create session")}, {Count(store.Labs().Count, "lab VM registration")}, " +
                "AI settings and any API key, appearance and the activity log.",
                Size(Database), false, true),
            new("investigations", "Investigation logs", Count(Investigations.Count(), "file"), Size(Investigations), false, true),
            new("vm-settings", "Automatic VM settings", "The switch, folder and limits.", Size(VmSettings), false, true),
            new("image", "Downloaded Ubuntu image", "Creating a VM automatically needs it, so it would be downloaded again.", Size(Image), true, true),
            new("key", "Lab SSH key", "Without it VeyraLabs cannot sign in to VMs already set up with it. Their setup would have to be run again.", Size(Key), true, false),
        };

        var warnings = new List<string>();
        var onVm = all.Where(a => a.LabId is not null && (a.Status is "active" or "paused" || a.SaveName.Length > 0)).ToArray();
        if (onVm.Length > 0)
            warnings.Add($"{Count(onVm.Length, "problem is", "problems are")} open or saved on a VM " +
                         $"({string.Join(", ", onVm.Select(a => library.Find(a.ExerciseId)?.Title ?? a.ExerciseId).Distinct())}). " +
                         "They stay on the VM and VeyraLabs forgets them. Restore the VM from its snapshot to clean it.");
        if (store.Labs().Count > 0)
            warnings.Add("Your VMs, their snapshots and your AI models are not deleted. VeyraLabs only forgets the VMs.");

        return new(folder, [.. parts], [.. warnings], Blocker(all), Phrase);
    }

    private string Blocker(List<AttemptRecord> all)
    {
        if (jobs.List().FirstOrDefault(j => j.EndedAt is null) is { } job) return $"Wait for \"{job.Title}\" to finish first.";
        if (labs.Activity.Status.Step is { } step) return $"Wait for the lab to finish first: {step}";
        if (all.Any(a => a.Status == "preparing")) return "Wait for the problem being set up to finish first.";
        if (store.Labs().Any(l => terminals.InUse(l.Id))) return "Close the open VM terminal first.";
        return "";
    }

    public async Task<DataSummary> ClearAsync(ClearRequest request)
    {
        if (request.Phrase != Phrase) throw new LabException($"Type \"{Phrase}\" to confirm.");
        await _gate.WaitAsync();
        try
        {
            if (Blocker(store.Attempts()) is { Length: > 0 } blocker) throw new LabException(blocker, 409);

            var files = Investigations.Concat(VmSettings)
                .Concat(request.Image ? Image : [])
                .Concat(request.Key ? Key : []).ToArray();
            var failed = new List<string>();
            foreach (var file in files)
            {
                try { File.Delete(file); }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException) { failed.Add(Path.GetFileName(file)); }
            }

            store.ClearAll();
            attempts.Forget();
            cases.Forget();
            library.ForgetSaved();

            return failed.Count == 0 ? Summary()
                : throw new LabException($"Your history and settings are deleted, but these files are in use and remain: {string.Join(", ", failed)}.", 500);
        }
        finally { _gate.Release(); }
    }
}
