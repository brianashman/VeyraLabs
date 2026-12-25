using System.Diagnostics;
using System.Text.Json.Serialization;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Data;

/// <summary>
/// One folder or large file. <c>Id</c> is what a request names it by; <c>Folder</c> is what "Open folder" opens.
/// </summary>
public sealed record StorageItem(string Id, string Group, string Name, string Folder, long Bytes, string Note, string[] Tags, bool Removable = false);

public sealed record StorageReport(string VmFolder, string ImageFolder, StorageItem[] Items);

public sealed record StorageRequest(string Id, bool Confirmed = false);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(StorageReport))]
[JsonSerializable(typeof(StorageRequest))]
public sealed partial class StorageJson : JsonSerializerContext;

/// <summary>The files this app downloaded or built outside the places only it writes to.</summary>
public static class MadeFiles
{
    private static readonly object Gate = new();

    private static string List(string dataDirectory) => System.IO.Path.Combine(dataDirectory, "made.txt");

    public static void Add(string dataDirectory, string path)
    {
        lock (Gate)
        {
            if (Contains(dataDirectory, path)) return;
            Directory.CreateDirectory(dataDirectory);
            File.AppendAllLines(List(dataDirectory), [System.IO.Path.GetFullPath(path)]);
        }
    }

    public static bool Contains(string dataDirectory, string path) =>
        File.Exists(List(dataDirectory)) && File.ReadLines(List(dataDirectory)).Contains(System.IO.Path.GetFullPath(path), StringComparer.OrdinalIgnoreCase);
}

/// <summary>
/// Shows where Veyra Labs' files and the lab VMs are. A request only ever names an entry of the list built here,
/// so nothing else can be opened or removed, and only files the app made itself can be removed.
/// </summary>
public sealed class StorageView(string dataDirectory, Store store, Provisioner vms, Action<string>? open = null)
{
    private const string Data = "data", Machines = "vms", Images = "images";

    public StorageReport Report()
    {
        var vmFolder = vms.Settings().Folder!;
        var imageFolder = vms.Image.Folder;
        var items = new List<StorageItem>();
        AddData(items);
        AddMachines(items, vmFolder);
        AddImages(items, vmFolder, imageFolder);
        return new(vmFolder, imageFolder, [.. items]);
    }

    public void Open(string id)
    {
        var folder = Find(id).Folder;
        if (!Directory.Exists(folder)) throw new LabException("That folder is no longer there.", 404);
        (open ?? Show)(folder);
    }

    public StorageReport Remove(string id, bool confirmed)
    {
        if (!confirmed) throw new LabException("Removing a file needs your explicit approval.");
        var item = Find(id);
        if (!item.Removable) throw new LabException("Veyra Labs does not remove that. Open its folder and decide there.", 403);
        try { File.Delete(item.Id); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new LabException("The file could not be removed. Close any program that is using it, then try again.", 409);
        }
        return Report();
    }

    private StorageItem Find(string id) =>
        Report().Items.FirstOrDefault(i => i.Id == id) ?? throw new LabException("That is not in the list.", 404);

    private static void Show(string folder)
    {
        var start = OperatingSystem.IsWindows()
            ? new ProcessStartInfo("explorer.exe", $"\"{folder}\"")
            : new ProcessStartInfo("xdg-open", [folder]);
        try { using var process = Process.Start(start); }
        catch (System.ComponentModel.Win32Exception) { throw new LabException("The folder could not be opened. Open it from your file manager instead."); }
    }

    private void AddData(List<StorageItem> items)
    {
        string At(params string[] parts) => Path.Combine([dataDirectory, .. parts]);
        void Entry(string path, string name, string note, long bytes, string folder) =>
            items.Add(new(path, Data, name, folder, bytes, note, []));

        Entry(dataDirectory, "Data folder", "Everything below, and the app's small settings files. Without it the app starts as new.",
            SizeOf(dataDirectory), dataDirectory);
        var database = new[] { "veyralabs.db", "veyralabs.db-wal", "veyralabs.db-shm" }.Sum(f => SizeOfFile(At(f)));
        if (database > 0)
            Entry(At("veyralabs.db"), "History and settings", "Your work, registered labs and AI settings. Clear parts of it under Advanced, Your data.", database, dataDirectory);
        if (Directory.Exists(At("ssh")))
            Entry(At("ssh"), "Lab SSH key", "Without it the app cannot reach your lab VMs until you run the setup script on each with a new key.", SizeOf(At("ssh")), At("ssh"));
        if (Directory.Exists(At("investigations")))
            Entry(At("investigations"), "Investigations", "Generated cases and their logs. Clear them under Advanced, Your data.", SizeOf(At("investigations")), At("investigations"));
        if (Directory.Exists(At("bundle")))
            Entry(At("bundle"), "Unpacked program files", "Written again whenever the app starts.", SizeOf(At("bundle")), At("bundle"));
        foreach (var log in new[] { "last-failed-vmware.log", "last-failed-console.log" }.Select(f => At("images", f)).Where(File.Exists))
            items.Add(new(log, Data, "Log of a VM that failed to build", At("images"), SizeOfFile(log), "Only for finding out why. Safe to remove.", [], Removable: true));
    }

    private void AddMachines(List<StorageItem> items, string vmFolder)
    {
        var labs = store.Labs().ToList();
        var halfBuilt = vms.HalfBuilt().Select(Path.GetFullPath).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var found = Below(vmFolder, ".vmx")
            .Concat(labs.Select(l => l.VmxPath).Where(File.Exists))
            // Also without a .vmx: a build can stop while the disk is still being copied.
            .Concat(halfBuilt)
            .Select(Path.GetFullPath).Distinct(StringComparer.OrdinalIgnoreCase);
        foreach (var vmx in found)
        {
            var folder = Path.GetDirectoryName(vmx)!;
            var lab = labs.FirstOrDefault(l => string.Equals(Path.GetFullPath(l.VmxPath), vmx, StringComparison.OrdinalIgnoreCase));
            var tags = new List<string>();
            if (MadeFiles.Contains(dataDirectory, vmx)) tags.Add("Made by Veyra Labs");
            if (lab is not null) tags.Add("Registered lab");
            if (File.Exists(Path.Combine(folder, "veyra-setup.iso"))) tags.Add("Set up for Veyra Labs");
            if (halfBuilt.Contains(vmx)) tags.Add("Half built");
            var snapshots = Snapshots(Path.ChangeExtension(vmx, ".vmsd"));
            var use = halfBuilt.Contains(vmx) ? "Veyra Labs closed while it was building a VM here. It may still be running."
                : lab is not null ? "Its exercises need it." : tags.Count > 0 ? "Needed only if you use it for exercises." : "Veyra Labs does not use it.";
            var count = snapshots == 0 ? "" : $" Includes {snapshots} snapshot{(snapshots == 1 ? "" : "s")}.";
            // A .vmx that sits directly in the VM folder shares it with others, so only the folder's own files count.
            var bytes = string.Equals(folder, Path.GetFullPath(vmFolder is { Length: > 0 } ? vmFolder : folder), StringComparison.OrdinalIgnoreCase)
                ? Files(folder).Sum(SizeOfFile) : SizeOf(folder);
            items.Add(new(vmx, Machines, Path.GetFileNameWithoutExtension(vmx), folder, bytes,
                $"{use}{count} To delete it, use VMware: Manage, then Delete from Disk.", [.. tags]));
        }
    }

    private void AddImages(List<StorageItem> items, string vmFolder, string imageFolder)
    {
        var own = Path.Combine(dataDirectory, "images");
        var found = Below(vmFolder, ".iso", ".ova", ".part")
            .Concat(Files(imageFolder, ".iso", ".ova", ".part")).Concat(Files(own, ".iso", ".ova", ".part"))
            .Select(Path.GetFullPath).Distinct(StringComparer.OrdinalIgnoreCase);
        foreach (var path in found)
        {
            var name = Path.GetFileName(path);
            var folder = Path.GetDirectoryName(path)!;
            var ubuntu = name.StartsWith(UbuntuImage.FileName, StringComparison.OrdinalIgnoreCase);
            // The data folder can be any folder, so even there only the file the app downloads counts.
            var made = ubuntu && (string.Equals(folder, Path.GetFullPath(own), StringComparison.OrdinalIgnoreCase) || MadeFiles.Contains(dataDirectory, path));
            if (name.EndsWith(".part", StringComparison.OrdinalIgnoreCase) && !made) continue;
            var note = made ? "New automatic VMs start from it. Safe to remove; it is downloaded again when needed."
                : name.Equals("veyra-setup.iso", StringComparison.OrdinalIgnoreCase)
                    ? "The setup disc for this VM. Not needed once the VM is set up and the disc is disconnected."
                    : "Veyra Labs did not download this. An installer image is only needed to install another VM from it.";
            items.Add(new(path, Images, name, folder, SizeOfFile(path), note, made ? ["Downloaded by Veyra Labs"] : [], Removable: made));
        }
    }

    private static int Snapshots(string vmsd)
    {
        try
        {
            var line = File.Exists(vmsd)
                ? File.ReadLines(vmsd).FirstOrDefault(l => l.StartsWith("snapshot.numSnapshots", StringComparison.OrdinalIgnoreCase)) : null;
            return int.TryParse(line?[(line.IndexOf('=') + 1)..].Trim().Trim('"'), out var n) ? n : 0;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return 0; }
    }

    // Links are not followed, so a size never counts, and a list never reaches, what is somewhere else.
    private static readonly EnumerationOptions Plain = new() { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint };

    private static IEnumerable<string> Files(string folder, params string[] extensions) => Matching(folder, 0, extensions);

    // Two folders down reaches VMs that were unpacked into a folder of their own inside another.
    private static IEnumerable<string> Below(string folder, params string[] extensions) => Matching(folder, 2, extensions);

    private static IEnumerable<string> Matching(string folder, int depth, string[] extensions) =>
        Path.IsPathFullyQualified(folder) && Directory.Exists(folder)
            ? Directory.EnumerateFiles(folder, "*", new EnumerationOptions
              {
                  RecurseSubdirectories = depth > 0, MaxRecursionDepth = depth, IgnoreInaccessible = true, AttributesToSkip = Plain.AttributesToSkip,
              }).Where(f => extensions.Length == 0 || extensions.Contains(Path.GetExtension(f), StringComparer.OrdinalIgnoreCase))
            : [];

    private static long SizeOfFile(string path) => new FileInfo(path) is { Exists: true } file ? file.Length : 0;

    private static long SizeOf(string folder) => Directory.Exists(folder)
        ? new DirectoryInfo(folder).EnumerateFiles("*", Plain).Sum(f => f.Length)
        : 0;
}
