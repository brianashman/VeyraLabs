using System.Text.Json;
using System.Text.Json.Nodes;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Labs.Provisioning;

/// <summary>
/// Asks the model to size and furnish one VM for one task. There is deliberately no fallback without a model:
/// every environment is too specific for one script. The model picks values; it never writes commands.
/// </summary>
public sealed class VmPlanner(AiClient ai, Store store)
{
    private static readonly JsonObject Schema = new()
    {
        ["type"] = "object",
        ["additionalProperties"] = false,
        ["required"] = new JsonArray("name", "summary", "memoryMb", "cpus", "diskGb", "swapMb", "packages", "users", "folders"),
        ["properties"] = new JsonObject
        {
            ["name"] = Of("string"),
            ["summary"] = Of("string"),
            ["memoryMb"] = Of("integer"),
            ["cpus"] = Of("integer"),
            ["diskGb"] = Of("integer"),
            ["swapMb"] = Of("integer"),
            ["packages"] = new JsonObject
            {
                ["type"] = "array",
                ["items"] = new JsonObject { ["type"] = "string", ["enum"] = new JsonArray(VmPolicy.Packages.Keys.Select(k => (JsonNode)k).ToArray()) },
            },
            ["users"] = new JsonObject { ["type"] = "array", ["items"] = Of("string") },
            ["folders"] = new JsonObject { ["type"] = "array", ["items"] = Of("string") },
        },
    };

    private static JsonObject Of(string type) => new() { ["type"] = type };

    public async Task<VmRequest> PlanAsync(string description, HostMemory memory, HostDisk disk, int processors, VmLimits limits, CancellationToken cancel)
    {
        var settings = store.AiSettings();
        // Loading a model takes the memory the VM needs, so plan with one that is already loaded: the chosen
        // one if it is, otherwise any chat model.
        var loaded = (await ai.ManagedModelsAsync(settings, cancel))?.Where(m => !m.Embedding && m.Instances.Length > 0).ToArray() ?? [];
        var model = (loaded.FirstOrDefault(m => m.Key == settings.Model) ?? loaded.FirstOrDefault())?.Key
            ?? await ai.ResolveModelAsync(settings, cancel);
        var roomy = settings with { MaxTokens = Math.Max(settings.MaxTokens, 4000) };
        using var json = await ai.CompleteJsonAsync(roomy, model,
            [new("system", Instructions(memory, disk, processors, limits)), new("user", description)], "vm_plan", Schema, cancel);
        return Read(json.RootElement);
    }

    private static string Instructions(HostMemory memory, HostDisk disk, int processors, VmLimits limits) => $"""
        You plan one Ubuntu Server virtual machine for a learner's practice task. It runs on their own computer.
        Plan for this task only, and be lean: take the least memory, processors and disk that will do the job well.
        A plain server needs 1024 MB. Databases, Java or Docker justify more. Never ask for more just because it is allowed.
        Limits right now: memoryMb at most {Math.Max(VmPolicy.SmallestMb, VmPolicy.MemoryCapMb(memory, limits))}, cpus at most {VmPolicy.CpuCap(memory, processors)}, diskGb {VmPolicy.SmallestDiskGb} to {Math.Max(VmPolicy.SmallestDiskGb, VmPolicy.DiskCapGb(disk, limits))}.
        A plain server needs 12 GB of disk. Only databases, container images or large toolchains justify more.

        Reply with one JSON object:
        - name: a short lowercase name for the machine.
        - summary: two sentences on what you set up and why it is sized that way.
        - memoryMb, cpus, diskGb: the size.
        - swapMb: 0, 1024 or 2048.
        - packages: only from this list, and only what the task needs:
        {string.Join('\n', VmPolicy.Packages.Select(p => $"  {p.Key}: {p.Value}"))}
        - users: extra Linux account names the task needs, or an empty list. They get no password and no sudo.
        - folders: names of folders to create under /srv, or an empty list.
        Python 3, curl and an SSH server are always installed. If the task needs something not listed, say so in summary.
        """;

    private static VmRequest Read(JsonElement root)
    {
        string Text(string name) => root.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString()! : "";
        int Number(string name) => root.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.Number && p.TryGetInt32(out var n)
            ? n : throw new LabException($"The model's plan has no usable {name}. Try again or pick another model.", 502);
        string[] List(string name) => root.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.Array
            ? p.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()!).ToArray()
            : [];
        return new(Text("name"), Text("summary"), Number("memoryMb"), Number("cpus"), Number("diskGb"), Number("swapMb"),
            List("packages"), List("users"), List("folders"));
    }
}
