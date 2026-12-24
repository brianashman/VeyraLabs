using System.Diagnostics;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Labs;

/// <summary>Addresses for real VMs and the key that reaches them.</summary>
public static class LabApi
{
    public static void MapLabs(this RouteGroupBuilder api, string keyPath, string dataDirectory)
    {
        api.MapGet("/system", (IVmrun vmrun) => new SystemStatus(vmrun.Available, File.Exists(keyPath), keyPath,
            File.Exists(keyPath + ".pub") ? File.ReadAllText(keyPath + ".pub").Trim() : "", dataDirectory, VmwareLabs.Snapshot));

        api.MapPost("/system/ssh-key", async (CancellationToken cancel) =>
        {
            if (File.Exists(keyPath)) throw new LabException("The lab key already exists.", 409);
            Directory.CreateDirectory(Path.GetDirectoryName(keyPath)!);
            var start = new ProcessStartInfo("ssh-keygen") { CreateNoWindow = true, RedirectStandardOutput = true };
            foreach (var arg in new[] { "-q", "-t", "ed25519", "-N", "", "-C", "veyralabs-lab-key", "-f", keyPath }) start.ArgumentList.Add(arg);
            using var process = Process.Start(start) ?? throw new LabException("ssh-keygen could not be started.");
            await process.WaitForExitAsync(cancel);
            if (process.ExitCode != 0) throw new LabException("ssh-keygen failed. Is the OpenSSH client installed?");
            return new SystemStatus(true, true, keyPath, File.ReadAllText(keyPath + ".pub").Trim(), dataDirectory, VmwareLabs.Snapshot);
        });

        api.MapGet("/labs", (Store store) => store.Labs().ToArray());
        api.MapGet("/labs/progress", (VmwareLabs labs) => labs.Activity.Status);
        api.MapPost("/labs/inspect", async (InspectRequest r, VmwareLabs labs, IVmrun vmrun, ExerciseLibrary library, CancellationToken cancel) =>
        {
            var inspection = VmxInspector.Inspect((r.VmxPath ?? "").Trim().Trim('"'), library.Os);
            var snapshots = vmrun.Available && inspection.Findings.All(f => f.Id != "file") ? await labs.ListSnapshotsAsync(inspection.VmxPath, cancel) : [];
            return new InspectResponse(inspection.DisplayName, inspection.Safe, inspection.Findings, snapshots);
        });
        api.MapGet("/labs/discovered", (IConfiguration config) => VmInventory.Read(config["VmInventoryPath"] ?? VmInventory.DefaultPath));
        api.MapPost("/labs/detect-ip", async (InspectRequest r, IVmrun vmrun, CancellationToken cancel) =>
        {
            var inspection = VmxInspector.Inspect((r.VmxPath ?? "").Trim().Trim('"'));
            if (inspection.Findings.Any(f => f.Id == "file")) throw new LabException("Give the full path to an existing .vmx file.");
            var output = (await vmrun.RunAsync(cancel, "getGuestIPAddress", inspection.VmxPath)).Trim();
            return System.Net.IPAddress.TryParse(output, out var address)
                ? new GuestAddress(address.ToString())
                : throw new LabException("VMware could not tell the address. Check the VM is on, or read it inside the VM.");
        });
        api.MapPost("/labs", (RegisterRequest r, VmwareLabs labs, ExerciseLibrary library, CancellationToken cancel) =>
            labs.RegisterAsync(r.Name ?? "", (r.VmxPath ?? "").Trim().Trim('"'), (r.Host ?? "").Trim(), r.Port, (r.User ?? "").Trim(),
                string.IsNullOrWhiteSpace(r.KeyPath) ? keyPath : r.KeyPath.Trim(), cancel, library.Os));
        // Read-only: proves isolation and identity again and looks for the snapshot.
        api.MapPost("/labs/{id}/check", async (string id, Store store, VmwareLabs labs, CancellationToken cancel) =>
        {
            var lab = store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("Unknown lab.", 404);
            using var connection = await labs.ConnectVerifiedAsync(lab, cancel);
            return new LabCheck((await labs.ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(VmwareLabs.Snapshot));
        });
        api.MapGet("/labs/{id}/boxes", async (string id, Store store, VmwareLabs labs, CancellationToken cancel) =>
        {
            var lab = store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("Unknown lab.", 404);
            return await labs.SupportsBoxesAsync(lab, cancel);
        });
        api.MapPost("/labs/{id}/snapshot", async (string id, ConfirmRequest r, Store store, VmwareLabs labs) =>
        {
            var lab = store.Labs().FirstOrDefault(l => l.Id == id) ?? throw new LabException("Unknown lab.", 404);
            // A baseline taken now would preserve a broken exercise as the "clean" state.
            if (store.Attempts().Any(a => a.LabId == id && (a.Status == "active" || a.NeedsRestore)))
                throw new LabException("Restore this VM before taking a snapshot.", 409);
            await labs.CreateSnapshotAsync(lab, r.Confirmed, CancellationToken.None);
            return Results.NoContent();
        });
        api.MapDelete("/labs/{id}", (string id, Store store) =>
        {
            // Forgets the registration only. The VM and its snapshots are never touched.
            if (store.Attempts().Any(a => a.LabId == id && (a.Status is "active" or "paused" || a.NeedsRestore)))
                throw new LabException("Restore this VM and finish or give up its saved problems before removing it.", 409);
            store.DeleteLab(id);
            return Results.NoContent();
        });

        api.MapGet("/labs/status", async (Store store, VmwareLabs labs, CancellationToken cancel) =>
        {
            var states = new List<LabState>();
            foreach (var lab in store.Labs())
            {
                try
                {
                    states.Add(new(lab.Id, lab.Name, await labs.IsRunningAsync(lab.VmxPath, cancel),
                        (await labs.ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(VmwareLabs.Snapshot), ""));
                }
                catch (LabException e) { states.Add(new(lab.Id, lab.Name, false, false, e.Message)); }
            }
            return states.ToArray();
        });
    }
}
