using System.Diagnostics;
using System.Text.Json.Serialization;
using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

var builder = WebApplication.CreateBuilder(args);
var dataDirectory = builder.Configuration["VEYRALABS_DATA"]
                    ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VeyraLabs");
var keyPath = Path.Combine(dataDirectory, "ssh", "veyralabs_ed25519");

builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, AppJson.Default));
builder.Services.AddSignalR(o => o.MaximumReceiveMessageSize = 128 * 1024)
    .AddJsonProtocol(o => o.PayloadSerializerOptions.TypeInfoResolverChain.Insert(0, AppJson.Default));
builder.Services.AddSingleton(_ => new Store(Path.Combine(dataDirectory, "veyralabs.db")));
builder.Services.AddSingleton<ExerciseLibrary>(_ => new ExerciseLibrary());
builder.Services.AddSingleton<IVmrun, Vmrun>();
builder.Services.AddSingleton<ISshConnector, SshConnector>();
builder.Services.AddSingleton(p => new VmwareLabs(p.GetRequiredService<IVmrun>(), p.GetRequiredService<ISshConnector>(),
    p.GetRequiredService<Store>(), HostOnlyNetwork.Contains));
builder.Services.AddSingleton<AttemptService>();
builder.Services.AddSingleton<TerminalRegistry>();

var app = builder.Build();
app.Services.GetRequiredService<AttemptService>().CloseOrphans();

// The app drives terminals and VMs, so only this computer's own pages may call it.
app.Use(async (context, next) =>
{
    var request = context.Request;
    var local = request.Host.Host is "localhost" or "127.0.0.1" or "[::1]";
    var origin = request.Headers.Origin.ToString();
    if (!local || (origin.Length > 0 && !origin.Equals($"{request.Scheme}://{request.Host}", StringComparison.OrdinalIgnoreCase)))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    try
    {
        await next();
    }
    catch (LabException e) when (!context.Response.HasStarted)
    {
        context.Response.StatusCode = e.Status;
        await context.Response.WriteAsJsonAsync(new ApiError(e.Message), AppJson.Default.ApiError);
    }
});

app.UseDefaultFiles();
app.UseStaticFiles();

var api = app.MapGroup("/api");

api.MapGet("/dashboard", (Store store, ExerciseLibrary library) => Scoring.Dashboard(store.Attempts(), library, DateTimeOffset.UtcNow));
api.MapGet("/exercises", (AttemptService attempts) => attempts.Exercises());
api.MapGet("/attempts", (AttemptService attempts) => attempts.History());
api.MapGet("/attempts/{id}", (string id, AttemptService attempts) => attempts.Get(id));
api.MapPost("/attempts", (StartRequest r, AttemptService attempts) => attempts.StartAsync(r.ExerciseId, r.LabId, r.Seed, r.Confirmed));
api.MapPost("/attempts/{id}/hypothesis", (string id, TextRequest r, AttemptService attempts) => attempts.SetHypothesis(id, r.Text));
api.MapPost("/attempts/{id}/hints", (string id, AttemptService attempts) => attempts.RequestHint(id));
api.MapPost("/attempts/{id}/submit", (string id, TextRequest r, AttemptService attempts) => attempts.SubmitAsync(id, r.Text));
api.MapPost("/attempts/{id}/abandon", (string id, AttemptService attempts) => attempts.AbandonAsync(id));
api.MapPost("/attempts/{id}/restore", (string id, ConfirmRequest r, AttemptService attempts) => attempts.RestoreAsync(id, r.Confirmed));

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
api.MapPost("/labs/inspect", async (InspectRequest r, VmwareLabs labs, IVmrun vmrun, CancellationToken cancel) =>
{
    var inspection = VmxInspector.Inspect(r.VmxPath.Trim().Trim('"'));
    var snapshots = vmrun.Available && inspection.Findings.All(f => f.Id != "file") ? await labs.ListSnapshotsAsync(inspection.VmxPath, cancel) : [];
    return new InspectResponse(inspection.DisplayName, inspection.Safe, inspection.Findings, snapshots);
});
api.MapPost("/labs", (RegisterRequest r, VmwareLabs labs, CancellationToken cancel) =>
    labs.RegisterAsync(r.Name, r.VmxPath.Trim().Trim('"'), r.Host.Trim(), r.Port, r.User.Trim(),
        string.IsNullOrWhiteSpace(r.KeyPath) ? keyPath : r.KeyPath.Trim(), cancel));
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
    if (store.Attempts().Any(a => a.LabId == id && (a.Status == "active" || a.NeedsRestore)))
        throw new LabException("Restore this VM before removing it.", 409);
    store.DeleteLab(id);
    return Results.NoContent();
});

app.MapHub<TerminalHub>("/hubs/terminal");
app.MapFallbackToFile("index.html");
app.Run();

namespace VeyraLabs.Api
{
    public sealed record ApiError(string Error);
    public sealed record StartRequest(string ExerciseId, string? LabId = null, int? Seed = null, bool Confirmed = false);
    public sealed record TextRequest(string Text);
    public sealed record ConfirmRequest(bool Confirmed);
    public sealed record InspectRequest(string VmxPath);
    public sealed record InspectResponse(string DisplayName, bool Safe, VmFinding[] Findings, string[] Snapshots);
    public sealed record RegisterRequest(string Name, string VmxPath, string Host, int Port, string User, string? KeyPath = null);
    public sealed record SystemStatus(bool VmrunFound, bool KeyExists, string KeyPath, string PublicKey, string DataDirectory, string SnapshotName);

    [JsonSerializable(typeof(ApiError))]
    [JsonSerializable(typeof(StartRequest))]
    [JsonSerializable(typeof(TextRequest))]
    [JsonSerializable(typeof(ConfirmRequest))]
    [JsonSerializable(typeof(InspectRequest))]
    [JsonSerializable(typeof(InspectResponse))]
    [JsonSerializable(typeof(RegisterRequest))]
    [JsonSerializable(typeof(SystemStatus))]
    [JsonSerializable(typeof(LabRecord))]
    [JsonSerializable(typeof(LabRecord[]))]
    [JsonSerializable(typeof(Dashboard))]
    [JsonSerializable(typeof(ExerciseSummary[]))]
    [JsonSerializable(typeof(AttemptView))]
    [JsonSerializable(typeof(AttemptView[]))]
    [JsonSerializable(typeof(Debrief))]
    [JsonSerializable(typeof(string))]
    [JsonSerializable(typeof(int))]
    [JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
    public sealed partial class AppJson : JsonSerializerContext;

    public partial class Program;
}
