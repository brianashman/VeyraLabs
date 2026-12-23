using Veyra.Labs.Environments;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api;

/// <summary>
/// What the app needs from one operating system it teaches. To add a system, add one of these to
/// <see cref="OperatingSystems"/>: content then names it in its "os" field.
/// </summary>
public sealed record OperatingSystemSupport(string Id, string Name, ILabCatalog Catalog)
{
    /// <summary>Whether problems can run on the built-in simulated server. Otherwise they need a real VM.</summary>
    public bool Simulated { get; init; }
    /// <summary>Whether the AI can write problems and projects for it. It builds from the Linux faults and parts.</summary>
    public bool Authoring { get; init; }
    /// <summary>Its commands inside a lab VM. Without them its problems cannot run on a real VM.</summary>
    public IGuest? Guest { get; init; }
    /// <summary>Whether a VMware guestOS value names this system.</summary>
    public Func<string, bool> IsGuest { get; init; } = _ => false;
}

public static class OperatingSystems
{
    /// <summary>What content is for when it does not say, and what the app shows until another is chosen.</summary>
    public const string Linux = "linux";
    public const string Windows = "windows";
    public const string Rocky = "rocky";

    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, OperatingSystemSupport> All = new(
        [KeyValuePair.Create(Linux, new OperatingSystemSupport(Linux, "Linux", LinuxCatalog.Instance) { Simulated = true, Authoring = true, Guest = LinuxGuest.Instance, IsGuest = VmxInspector.IsLinux }),
         KeyValuePair.Create(Windows, new OperatingSystemSupport(Windows, "Windows Server", WindowsCatalog.Instance) { Guest = WindowsGuest.Instance, IsGuest = VmxInspector.IsWindowsServer }),
         KeyValuePair.Create(Rocky, new OperatingSystemSupport(Rocky, "Rocky Linux", RockyCatalog.Instance) { Guest = RockyGuest.Instance, IsGuest = VmxInspector.IsLinux })]);

    /// <summary>Every supported system, Linux first.</summary>
    public static IEnumerable<string> Ids => All.Keys.OrderBy(id => id != Linux).ThenBy(id => id);

    public static void Add(OperatingSystemSupport system) => All[system.Id] = system;

    public static OperatingSystemSupport? Find(string id) => All.GetValueOrDefault(id);

    public static OperatingSystemSupport Get(string id) => Find(id) ?? throw new LabException($"The app does not support '{id}'.", 409);
}
