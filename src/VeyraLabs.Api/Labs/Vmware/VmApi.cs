using System.Text.Json.Serialization;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Labs.Vmware;

public sealed record VmState(string Id, string Name, bool Running, int OpenProblems, string Problem, DateTimeOffset? ShutsDownAt = null);
public sealed record SandboxInfo(bool Container, string Blocker);

[JsonSerializable(typeof(VmState[]))]
[JsonSerializable(typeof(SandboxInfo))]
[JsonSerializable(typeof(VmIdleSettings))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
public sealed partial class VmJson : JsonSerializerContext;

/// <summary>The registered VMs as the top bar shows them.</summary>
public static class VmApi
{
    public static void MapVms(this RouteGroupBuilder api)
    {
        api.MapGet("/vms", async (Store store, VmwareLabs labs, IdleShutdown idle, CancellationToken cancel) =>
        {
            var open = store.Attempts().Where(a => a.Status == "active" && a.LabId is not null).ToLookup(a => a.LabId!);
            var states = new List<VmState>();
            foreach (var lab in store.Labs())
            {
                try { states.Add(new(lab.Id, lab.Name, await labs.IsRunningAsync(lab.VmxPath, cancel), open[lab.Id].Count(), "", idle.ShutsDownAt(lab.Id))); }
                catch (LabException e) { states.Add(new(lab.Id, lab.Name, false, open[lab.Id].Count(), e.Message)); }
            }
            return states.ToArray();
        });
        api.MapGet("/vms/idle", (Store store) => store.VmIdle());
        api.MapPut("/vms/idle", (VmIdleSettings next, Store store) =>
        {
            store.SaveVmIdle(next.Validated());
            return next;
        });
        // Asking to keep it on is itself use: the request restarts the wait.
        api.MapPost("/vms/{id}/keep", (string id, Store store) =>
        {
            Find(store, id);
            return Results.NoContent();
        });
        api.MapGet("/vms/{id}/sandbox", async (string id, Store store, VmwareLabs labs, CancellationToken cancel) =>
        {
            var (container, blocker) = await labs.SandboxAsync(Find(store, id), cancel);
            return new SandboxInfo(container, blocker);
        });
        // Not tied to the request: closing the page must not leave a VM half started or half stopped.
        api.MapPost("/vms/{id}/start", async (string id, ConfirmRequest r, Store store, VmwareLabs labs) =>
        {
            await labs.StartVmAsync(Find(store, id), r.Confirmed, CancellationToken.None);
            return Results.NoContent();
        });
        api.MapPost("/vms/{id}/shutdown", async (string id, ConfirmRequest r, Store store, VmwareLabs labs) =>
        {
            await labs.ShutDownVmAsync(Find(store, id), r.Confirmed, CancellationToken.None);
            return Results.NoContent();
        });
        api.MapPost("/vms/{id}/sandbox-reset", async (string id, ConfirmRequest r, Store store, VmwareLabs labs) =>
        {
            await labs.ResetSandboxAsync(Find(store, id), r.Confirmed, CancellationToken.None);
            return Results.NoContent();
        });
    }

    public static LabRecord Find(Store store, string id) =>
        store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("Unknown lab.", 404);
}
