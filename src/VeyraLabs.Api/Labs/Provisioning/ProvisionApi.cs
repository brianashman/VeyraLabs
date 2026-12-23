using System.Text.Json.Serialization;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Labs.Provisioning;

public sealed record ProvisionStatus(bool Enabled, string Folder, bool ImageReady, int ImageMb, long FreeMb, long TotalMb,
    int FreePercent, long DiskFreeMb, int DiskFreePercent, long MemoryKeepMb, long DiskKeepMb, VmLimits Limits, string Blocker, string LimitWarning,
    string VmwareFolder, string ImageFolder);

public sealed record ProvisionRequest(string Description, bool Confirmed = false, bool OverrideLimits = false);

[JsonSerializable(typeof(AutoVmSettings))]
[JsonSerializable(typeof(ProvisionStatus))]
[JsonSerializable(typeof(ProvisionRequest))]
[JsonSerializable(typeof(CreatedVm))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
public sealed partial class ProvisionJson : JsonSerializerContext;

public static class ProvisionApi
{
    public static void AddProvisioning(this IServiceCollection services, string dataDirectory, string keyPath)
    {
        services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, ProvisionJson.Default));
        services.AddSingleton<IVmHost, VmHost>();
        // Its own handler: unlike AI requests, the image download must follow Ubuntu's redirect.
        services.AddSingleton(p => new UbuntuImage(new SocketsHttpHandler(), Path.Combine(dataDirectory, "images"),
            () => p.GetRequiredService<Provisioner>().Settings().ImageFolder, path => MadeFiles.Add(dataDirectory, path)));
        services.AddSingleton<VmPlanner>();
        services.AddSingleton(p => new Provisioner(p.GetRequiredService<VmwareLabs>(), p.GetRequiredService<IVmrun>(),
            p.GetRequiredService<IVmHost>(), p.GetRequiredService<UbuntuImage>(), p.GetRequiredService<VmPlanner>(),
            p.GetRequiredService<Store>(), HostOnlyNetwork.Contains, dataDirectory, keyPath));
    }

    public static void MapProvisioning(this RouteGroupBuilder api)
    {
        api.MapGet("/provision", (Provisioner vms, AiClient ai, Store store, CancellationToken cancel) => StatusAsync(vms, ai, store, cancel));
        api.MapPut("/provision", async (AutoVmSettings next, Provisioner vms, AiClient ai, Store store, CancellationToken cancel) =>
        {
            vms.Save(next);
            return await StatusAsync(vms, ai, store, cancel);
        });
        api.MapPost("/provision/image", async (Provisioner vms, AiClient ai, Store store) =>
        {
            await vms.DownloadImageAsync(CancellationToken.None);
            return await StatusAsync(vms, ai, store, CancellationToken.None);
        });
        // Not tied to the request: closing the page must not leave a VM half built.
        api.MapPost("/provision/vms", (ProvisionRequest r, Provisioner vms) => r.Confirmed
            ? vms.CreateAsync(r.Description, CancellationToken.None, r.OverrideLimits)
            : throw new LabException("Creating a VM needs your explicit approval."));
    }

    private static async Task<ProvisionStatus> StatusAsync(Provisioner vms, AiClient ai, Store store, CancellationToken cancel)
    {
        var settings = vms.Settings();
        var memory = vms.Host.Memory();
        var disk = vms.Host.Disk(settings.Folder!);
        var blocker = vms.Blocker();
        if (blocker.Length == 0)
        {
            try
            {
                if ((await ai.ListModelsAsync(store.AiSettings(), cancel)).Length == 0) blocker = "The AI server has no chat model available.";
            }
            catch (LabException e) { blocker = $"Automatic VM creation needs the AI model. {e.Message}"; }
        }
        return new(settings.Enabled, settings.Folder!, vms.Image.Ready, UbuntuImage.ApproximateMb, memory.FreeMb, memory.TotalMb,
            memory.FreePercent, disk.FreeMb, disk.FreePercent, settings.Limits!.MemoryKeepMb(memory), settings.Limits.DiskKeepMb(disk), settings.Limits, blocker, vms.LimitWarning(),
            vms.Host.DefaultVmFolder, vms.Image.Folder);
    }
}
