namespace VeyraLabs.Api.Labs.Vmware;

public sealed record DiscoveredVm(string Name, string Path);

/// <summary>Reads VMware Workstation's own library list, so the learner can pick a VM instead of typing its path.</summary>
public static class VmInventory
{
    public static string DefaultPath => System.IO.Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "VMware", "inventory.vmls");

    public static DiscoveredVm[] Read(string inventoryPath)
    {
        if (!File.Exists(inventoryPath)) return [];
        var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in File.ReadLines(inventoryPath))
        {
            var at = line.IndexOf('=');
            if (at > 0) values[line[..at].Trim()] = line[(at + 1)..].Trim().Trim('"');
        }
        return values
            .Where(v => v.Key.EndsWith(".config", StringComparison.OrdinalIgnoreCase) && v.Value.EndsWith(".vmx", StringComparison.OrdinalIgnoreCase) && File.Exists(v.Value))
            .Select(v => new DiscoveredVm(
                values.GetValueOrDefault(v.Key[..^".config".Length] + ".DisplayName") is { Length: > 0 } name ? name : System.IO.Path.GetFileNameWithoutExtension(v.Value),
                v.Value))
            .DistinctBy(v => v.Path, StringComparer.OrdinalIgnoreCase)
            .OrderBy(v => v.Name, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }
}
