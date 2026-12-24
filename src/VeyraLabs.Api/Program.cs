using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using VeyraLabs.Api;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Drills;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Soc;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Preferences;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

var builder = WebApplication.CreateBuilder(args);
var appData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
var dataDirectory = builder.Configuration["VEYRALABS_DATA"];
if (dataDirectory is null)
{
    dataDirectory = Path.Combine(appData, TestBuild.Active ? TestBuild.Folder : "VeyraLabs");
    if (TestBuild.Active) TestBuild.Seed(Path.Combine(appData, "VeyraLabs"), dataDirectory);
}
if (TestBuild.Active && !args.Any(a => a.StartsWith("--urls", StringComparison.OrdinalIgnoreCase))) builder.Configuration["Urls"] = TestBuild.Url;
var keyPath = Path.Combine(dataDirectory, "ssh", "veyralabs_ed25519");
// The one-file build has no settings file beside it, and is started by opening it.
if (SingleFile.Active)
{
    VeyraAdapter.ScenarioFolder = SingleFile.Unpack(dataDirectory);
    if (builder.Configuration["Urls"] is null) builder.WebHost.UseUrls("http://localhost:5180");
    // (A test build has already set its own.)
    builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
}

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
builder.Services.AddSingleton<Walkthroughs>();
builder.Services.AddSingleton<People>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, PeopleJson.Default));
builder.Services.AddSingleton<HttpMessageHandler>(_ => new SocketsHttpHandler { AllowAutoRedirect = false, ConnectCallback = VeyraLabs.Api.Ai.LoopbackConnect.ConnectAsync });
builder.Services.AddSingleton<AiClient>();
builder.Services.AddSingleton<Tutor>();
builder.Services.AddSingleton<Knowledge>();
builder.Services.AddSingleton<Helper>();
builder.Services.AddSingleton<Studio>();
builder.Services.AddSingleton<ProjectWriter>();
builder.Services.AddSingleton<LabDesk>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, AskJson.Default));
builder.Services.AddSingleton<ProblemSearch>();
builder.Services.AddSingleton<QuestionService>();
builder.Services.AddSingleton<LessonService>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, LessonJson.Default));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, RoomJson.Default));
builder.Services.AddSingleton<SkillSummaries>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, SummaryJson.Default));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, QuestionJson.Default));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, DrillJson.Default));
builder.Services.AddSingleton<LocalModels>();
builder.Services.AddSingleton<JobLog>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, VmJson.Default));
builder.Services.AddSingleton<TerminalRegistry>();
builder.Services.AddProvisioning(dataDirectory, keyPath);
builder.Services.AddSingleton(p =>
{
    var labs = p.GetRequiredService<VmwareLabs>();
    var log = p.GetRequiredService<JobLog>();
    return new IdleShutdown(p.GetRequiredService<Store>(), (lab, cancel) => labs.IsRunningAsync(lab.VmxPath, cancel),
        () => labs.Activity.Status.Step is not null, p.GetRequiredService<TerminalRegistry>().InUse,
        (lab, minutes) => log.TrackAsync("Shutting down an idle VM",
            $"{lab.Name} was not used for {minutes} minutes. Change this under Settings, Advanced.", true,
            () => labs.ShutDownVmAsync(lab, confirmed: true, CancellationToken.None)),
        p.GetRequiredService<ILogger<IdleShutdown>>());
});
builder.Services.AddHostedService(p => p.GetRequiredService<IdleShutdown>());
builder.Services.AddInvestigations(dataDirectory);
builder.Services.AddSingleton(p => ActivatorUtilities.CreateInstance<DataCleaner>(p, dataDirectory));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, DataJson.Default));
builder.Services.AddSingleton(p => new StorageView(dataDirectory, p.GetRequiredService<Store>(), p.GetRequiredService<Provisioner>()));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, StorageJson.Default));

builder.Services.AddSingleton<Updates>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, UpdateJson.Default));
builder.Services.AddSingleton<SettingsService>();
builder.Services.AddSingleton<SettingsAssistant>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, SettingsJson.Default));
builder.Services.AddSingleton<ProgressTransfer>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, BuildingJson.Default));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, ProgressJson.Default));

var app = builder.Build();
app.Services.GetRequiredService<Studio>().LoadSaved(app.Logger);
var settings = app.Services.GetRequiredService<Store>();
app.Services.GetRequiredService<ExerciseLibrary>().Chosen = () => settings.ChosenSystem();
app.Services.GetRequiredService<AttemptService>().CloseOrphans();

// The app drives terminals and VMs, so only this computer's own pages may call it.
app.Use(async (context, next) =>
{
    var request = context.Request;
    // No page may frame the app: a click inside a frame would arrive as the app's own request.
    context.Response.Headers.XFrameOptions = "DENY";
    context.Response.Headers.ContentSecurityPolicy = "frame-ancestors 'none'";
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

// Slow or large work is recorded, so the learner can always see what the app is doing.
var jobs = app.Services.GetRequiredService<JobLog>();
app.Services.GetRequiredService<VmwareLabs>().Activity.Reported = jobs.Step;
app.Use((context, next) => JobTracking.Describe(context) is { } job
    ? jobs.TrackAsync(job.Title, job.Detail, job.Keep, () => next(context))
    : next(context));

// Anything done with a VM, or a problem on it, restarts its idle wait.
var idle = app.Services.GetRequiredService<IdleShutdown>();
app.Use((context, next) =>
{
    var parts = (context.Request.Path.Value ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries);
    if (HttpMethods.IsPost(context.Request.Method) && parts is ["api", var kind, var id, ..])
    {
        var labId = kind is "vms" or "labs" ? id : kind == "attempts" ? context.RequestServices.GetRequiredService<Store>().FindAttempt(id)?.LabId : null;
        if (labId is not null) idle.Touch(labId);
    }
    return next(context);
});

if (SingleFile.Active) app.Environment.WebRootFileProvider = SingleFile.WebFiles();
app.UseDefaultFiles();
app.UseStaticFiles();

var api = app.MapGroup("/api");

api.MapDrills();
api.MapBuilding();
api.MapGet("/dashboard", (Store store, ExerciseLibrary library, QuestionService questions) =>
    Scoring.Dashboard(store.Attempts(), library, DateTimeOffset.UtcNow, store.QuestionAnswers(), store.LessonRuns(), questions.Due().Due));
api.MapGet("/systems", (ExerciseLibrary library) => new SystemChoice(library.Os,
    OperatingSystems.Ids.Where(library.HasContent).ToArray()));
api.MapGet("/exercises", (AttemptService attempts) => attempts.Exercises());
api.MapGet("/projects", (AttemptService attempts) => attempts.Projects());
api.MapPost("/projects/write", (ProjectRequest r, ProjectWriter writer, CancellationToken cancel) => writer.WriteAsync(r, cancel));
api.MapPost("/ask", async (AskRequest r, LabDesk desk, HttpContext context) =>
{
    // One JSON object to a line, each sent as it happens, so the page can show what is being done.
    var cancel = context.RequestAborted;
    async Task Say(AskEvent line)
    {
        if (!context.Response.HasStarted) context.Response.ContentType = "application/x-ndjson; charset=utf-8";
        await context.Response.WriteAsync(JsonSerializer.Serialize(line, AskJson.Default.AskEvent) + "\n", cancel);
        await context.Response.Body.FlushAsync(cancel);
    }
    try { await desk.AskAsync(r, Say, cancel); }
    catch (LabException e) when (context.Response.HasStarted) { await Say(new("failed", e.Message)); }
});
api.MapPost("/ask/{id}/keep", (string id, LabDesk desk) => desk.Keep(id));
api.MapGet("/problems", (ProblemSearch search) => search.All());
api.MapPost("/problems/search", (ProblemSearchRequest r, ProblemSearch search, CancellationToken cancel) => search.SearchAsync(r, cancel));
api.MapQuestions();
api.MapLessons();
api.MapRooms();
api.MapSkillSummary();
api.MapGet("/attempts", (AttemptService attempts) => attempts.History());
api.MapGet("/attempts/{id}", (string id, AttemptService attempts) => attempts.Get(id));
api.MapPost("/attempts", (StartRequest r, AttemptService attempts) => attempts.StartAsync(r.ExerciseId, r.LabId, r.Seed, r.Confirmed));
api.MapGet("/attempts/{id}/health", (string id, AttemptService attempts) => attempts.HealthAsync(id));
api.MapPost("/attempts/{id}/power", (string id, PowerRequest r, AttemptService attempts) => attempts.PowerAsync(id, r.On));
api.MapPost("/attempts/{id}/leave", (string id, AttemptService attempts) => attempts.LeaveAsync(id));
api.MapGet("/attempts/{id}/look/{view}", (string id, string view, string unit, AttemptService attempts) => attempts.LookAsync(id, view, unit));
api.MapPost("/attempts/{id}/hypothesis", (string id, TextRequest r, AttemptService attempts) => attempts.SetHypothesis(id, r.Text));
api.MapPost("/attempts/{id}/check", (string id, AttemptService attempts) => attempts.CheckProgressAsync(id));
api.MapPost("/attempts/{id}/hints", (string id, AttemptService attempts) => attempts.RequestHint(id));
api.MapPost("/attempts/{id}/submit", (string id, TextRequest r, AttemptService attempts) => attempts.SubmitAsync(id, r.Text));
api.MapPost("/attempts/{id}/abandon", (string id, AttemptService attempts) => attempts.AbandonAsync(id));
api.MapPost("/attempts/{id}/reset", (string id, ConfirmRequest r, AttemptService attempts) => attempts.ResetAsync(id, r.Confirmed));
api.MapPost("/attempts/{id}/restore", (string id, ConfirmRequest r, AttemptService attempts) => attempts.RestoreAsync(id, r.Confirmed));

api.MapPost("/attempts/{id}/save", (string id, ConfirmRequest r, AttemptService attempts) => attempts.SaveProgressAsync(id, r.Confirmed));
api.MapPost("/attempts/{id}/resume", (string id, ConfirmRequest r, AttemptService attempts) => attempts.ResumeAsync(id, r.Confirmed));
api.MapPost("/attempts/{id}/delete-save", (string id, ConfirmRequest r, AttemptService attempts) => attempts.DeleteSaveAsync(id, r.Confirmed));
api.MapPost("/labs/{id}/restore", async (string id, ConfirmRequest r, AttemptService attempts) =>
{
    await attempts.RestoreLabAsync(id, r.Confirmed);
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

api.MapGet("/progress/export", (ProgressTransfer progress) =>
    Results.File(progress.Export(), "application/json", $"veyralabs-progress-{DateTime.Now:yyyy-MM-dd}.json"));
api.MapPost("/progress/import", (HttpRequest request, ProgressTransfer progress) => progress.ImportAsync(request.Body, request.HttpContext.RequestAborted));
api.MapGet("/data", (DataCleaner data) => data.Summary());
api.MapPost("/data/clear", (ClearRequest request, DataCleaner data) => data.ClearAsync(request));
api.MapGet("/storage", (StorageView storage) => storage.Report());
api.MapPost("/storage/open", (StorageRequest r, StorageView storage) =>
{
    storage.Open(r.Id);
    return Results.NoContent();
});
api.MapPost("/storage/remove", (StorageRequest r, StorageView storage) => storage.Remove(r.Id, r.Confirmed));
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

// An API key is write-only: it is never sent back to the browser, or to a different server than it was saved for.
// Each choice of server keeps its own address and key, so switching back and forth loses nothing.
static AiSettings Merge(AiRequest r, AiSettings saved)
{
    var next = new AiSettings(r.Endpoint, r.Model, r.Temperature, r.MaxTokens, r.TimeoutSeconds, r.ApiKey ?? "").Validated();
    var server = r.Server is "lmstudio" or "unsloth" or "other" ? r.Server : ChoiceOf(saved);
    var kept = Choices(saved);
    var at = Authority(next.Endpoint);
    if (r.ApiKey is null)
        next = next with { ApiKey = kept.OrderBy(k => k.Server == server ? 0 : 1).FirstOrDefault(k => k.ApiKey.Length > 0 && Authority(k.Endpoint) == at)?.ApiKey ?? "" };
    // An empty key, sent on purpose, forgets the one for this address.
    else if (r.ApiKey.Length == 0)
        kept = [.. kept.Select(k => Authority(k.Endpoint) == at ? k with { ApiKey = "" } : k)];
    return next with { Server = server, Saved = [.. kept.Where(k => k.Server != server), new SavedServer(server, next.Endpoint, next.ApiKey)] };
}
static string Authority(string endpoint) => new Uri(endpoint).GetLeftPart(UriPartial.Authority);
// Someone who saved an address before there was a choice gets the one that fits it.
static string ChoiceOf(AiSettings s) => s.Server.Length > 0 ? s.Server
    : new Uri(s.Endpoint) is { IsLoopback: true, Port: var port } ? port switch { 1234 => "lmstudio", 8888 or 8000 => "unsloth", _ => "other" } : "other";
static SavedServer[] Choices(AiSettings s) =>
    [.. (s.Saved ?? []).Where(k => k.Server != ChoiceOf(s)), new SavedServer(ChoiceOf(s), s.Endpoint, s.ApiKey)];
static AiView Show(AiSettings s) => new(s.Endpoint, s.Model, s.Temperature, s.MaxTokens, s.TimeoutSeconds, s.ApiKey.Length > 0, ChoiceOf(s),
    [.. Choices(s).Select(k => new AiChoice(k.Server, k.Endpoint, k.ApiKey.Length > 0))]);

// Appearance choices live with the app's data, so they survive a cleared or different browser.
api.MapGet("/preferences", (Store store) => Results.Content(store.Preferences(), "application/json"));
api.MapPut("/preferences", (JsonElement preferences, Store store) =>
{
    var json = preferences.GetRawText();
    if (preferences.ValueKind != JsonValueKind.Object || json.Length > 16_000) throw new LabException("Those are not preferences.");
    store.SavePreferences(json);
    return Results.NoContent();
});

// The pages ask when they open. Only a person's yes makes that reach the internet.
api.MapGet("/updates", (Updates updates, CancellationToken cancel) => updates.OpenAsync(cancel));
api.MapPost("/updates/check", (Updates updates, CancellationToken cancel) => updates.CheckAsync(cancel));
api.MapPut("/updates", (UpdateChoice r, Updates updates, CancellationToken cancel) => updates.ChooseAsync(r.Automatic, cancel));

// Asked for when the lab partner is opened, which is when a question is likely. Not waited for.
api.MapPost("/ai/warm", (AiClient ai, Store store) => { _ = ai.WarmUpAsync(store.AiSettings()); return Results.Accepted(); });
// Somebody looking at the AI settings may just have started their server.
api.MapGet("/ai/settings", (Store store, LocalModels models) =>
{
    models.Forget();
    return Show(store.AiSettings());
});
api.MapPut("/ai/settings", (AiRequest r, Store store) =>
{
    var next = Merge(r, store.AiSettings());
    store.SaveAiSettings(next);
    return Show(next);
});
api.MapPost("/ai/test", (AiRequest r, Store store, AiClient ai, CancellationToken cancel) =>
    ServerCheck.RunAsync(ai, Merge(r, store.AiSettings()), cancel));
api.MapPost("/ai/find", (AiClient ai, CancellationToken cancel) => ServerCheck.FindAsync(ai, cancel));

api.MapGet("/ai/status", async (Store store, AiClient ai, CancellationToken cancel) =>
{
    var report = await ServerCheck.RunAsync(ai, store.AiSettings(), cancel);
    return new AiStatus(report.Ok, report.Message);
});
api.MapPost("/attempts/{id}/review", (string id, Tutor tutor, CancellationToken cancel) => tutor.ReviewAsync(id, cancel));
api.MapGet("/attempts/{id}/people", (string id, People people) => people.List(id));
api.MapPost("/attempts/{id}/people", (string id, AskPerson r, People people, CancellationToken cancel) => people.AskAsync(id, r, cancel));
api.MapGet("/attempts/{id}/walk", (string id, Walkthroughs walks) => walks.Get(id));
api.MapPost("/attempts/{id}/walk", (string id, Walkthroughs walks) => walks.Start(id));
api.MapPost("/attempts/{id}/walk/run", (string id, WalkRequest r, Walkthroughs walks, CancellationToken cancel) => walks.RunAsync(id, r.Step, cancel));
api.MapPost("/attempts/{id}/walk/say", (string id, WalkRequest r, Walkthroughs walks, CancellationToken cancel) => walks.SayAsync(id, r.Step, r.After, cancel));
api.MapPost("/attempts/{id}/walk/ask", (string id, WalkRequest r, Walkthroughs walks, HttpContext context) =>
    StreamText(context, walks.AskAsync(id, r.Step, r.Text, context.RequestAborted)));
api.MapPost("/attempts/{id}/chat", (string id, TextRequest r, Tutor tutor, HttpContext context) =>
    StreamText(context, tutor.ChatAsync(id, r.Text, context.RequestAborted)));
api.MapGet("/helper/context", (string? attemptId, Helper helper) => helper.Context(attemptId));
api.MapPost("/helper/chat", async (HelperRequest r, Helper helper, HttpContext context) =>
{
    var prepared = await helper.PrepareAsync(r, context.RequestAborted);
    // What was looked up travels ahead of the answer, so the learner can see it.
    context.Response.Headers["X-Partner-Used"] = Uri.EscapeDataString(string.Join("\n", prepared.Used));
    await StreamText(context, helper.ReplyAsync(prepared, context.RequestAborted));
});

// Sends a model's words as they arrive.
static async Task StreamText(HttpContext context, IAsyncEnumerable<string> words)
{
    var cancel = context.RequestAborted;
    await using var reply = words.GetAsyncEnumerator(cancel);
    // Wait for the first words before answering, so failures still arrive as ordinary errors.
    var more = await reply.MoveNextAsync();
    context.Response.ContentType = "text/plain; charset=utf-8";
    try
    {
        while (more)
        {
            await context.Response.WriteAsync(reply.Current, cancel);
            await context.Response.Body.FlushAsync(cancel);
            more = await reply.MoveNextAsync();
        }
    }
    catch (Exception e) when (e is LabException or IOException or HttpRequestException or OperationCanceledException)
    {
        context.Abort(); // the browser sees a broken stream, not a silently shortened answer
    }
}

api.MapSettings();
api.MapVms();
api.MapGet("/activity", (JobLog log) => log.List());
api.MapGet("/machine", (LocalModels models, CancellationToken cancel) => models.ReadAsync(cancel));
api.MapGet("/ai/models", (LocalModels models, CancellationToken cancel) => models.ListAsync(cancel));
api.MapPost("/ai/models/load", (ModelRequest r, LocalModels models) => models.LoadAsync(r.Model));
api.MapPost("/ai/models/unload", (InstanceRequest r, LocalModels models) => models.UnloadAsync(r.InstanceId));
api.MapGet("/ai/capabilities", (string? model, Studio studio, CancellationToken cancel) => studio.CapabilitiesAsync(model, cancel));

api.MapGet("/studio/faults", () => FaultCatalog.All.Select(f => new FaultInfo(f.Id, f.Label, f.Category, f.Family)).ToArray());
api.MapGet("/studio/sessions", (Store store) => store.ChatSessions().ToArray());
api.MapPost("/studio/sessions", (Studio studio) => studio.Create());
api.MapGet("/studio/sessions/{id}", (string id, Studio studio) => studio.Get(id));
api.MapDelete("/studio/sessions/{id}", (string id, Store store) =>
{
    store.DeleteChatSession(id);
    return Results.NoContent();
});
api.MapPut("/studio/sessions/{id}", (string id, RenameRequest r, Studio studio) => studio.Rename(id, r.Title));
api.MapDelete("/studio/sessions", (Store store) =>
{
    store.DeleteChatSessions();
    return Results.NoContent();
});
api.MapPost("/studio/sessions/{id}/messages", (string id, StudioRequest r, Studio studio, CancellationToken cancel) => studio.SendAsync(id, r, cancel));
api.MapPost("/studio/sessions/{id}/messages/{seq:long}/publish", (string id, long seq, Studio studio) => studio.PublishAsync(id, seq));
api.MapDelete("/exercises/{id}", (string id, Studio studio) =>
{
    studio.Remove(id);
    return Results.NoContent();
});
api.MapGet("/exercises/removed", (Studio studio) => studio.Removed());
api.MapPost("/exercises/{id}/restore", (string id, Studio studio) =>
{
    studio.Restore(id);
    return Results.NoContent();
});
api.MapPost("/exercises", async (NewProblem r, Studio studio) =>
{
    await studio.Add(r);
    return Results.NoContent();
});

api.MapProvisioning();
api.MapInvestigations();
api.MapSoc();
api.MapPost("/logs/explain", (ExplainRecord r, SocAssistant a, HttpContext context) => StreamText(context, a.ExplainRecordAsync(r, context.RequestAborted)));
api.MapPost("/soc/shifts/{id}/alerts/{alert}/explain", (string id, string alert, SocAssistant a, HttpContext context) =>
    StreamText(context, a.ExplainAlertAsync(id, alert, context.RequestAborted)));
api.MapPost("/soc/shifts/{id}/report-check", (string id, ReportCheck r, SocAssistant a, HttpContext context) =>
    StreamText(context, a.CheckReportAsync(id, r, context.RequestAborted)));
api.MapPost("/places/summary", (PlaceStory r, SocAssistant a, HttpContext context) => StreamText(context, a.TellJobAsync(r, context.RequestAborted)));
api.MapPost("/soc/plan", (PlanShift r, SocAssistant a, CancellationToken cancel) => a.PlanAsync(r, cancel));
VeyraLabs.Api.Mine.MyContent.Endpoints(api);

app.MapHub<TerminalHub>("/hubs/terminal");
app.MapServerChecks();
app.MapFallbackToFile("index.html");
if (app.Configuration.GetValue("OpenBrowser", SingleFile.Active))
    app.Lifetime.ApplicationStarted.Register(() =>
    {
        var url = app.Urls.FirstOrDefault() ?? "http://localhost:5180";
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or PlatformNotSupportedException)
        {
            app.Logger.LogWarning("Open {Url} in your browser.", url);
        }
    });
app.Run();

namespace VeyraLabs.Api
{
    public sealed record ApiError(string Error);
    public sealed record StartRequest(string ExerciseId, string? LabId = null, int? Seed = null, bool Confirmed = false);
    public sealed record TextRequest(string Text);
    public sealed record ConfirmRequest(bool Confirmed);
    public sealed record InspectRequest(string VmxPath);
    public sealed record InspectResponse(string DisplayName, bool Safe, VmFinding[] Findings, string[] Snapshots);
    public sealed record LabCheck(bool Snapshot);
    public sealed record LabState(string Id, string Name, bool Running, bool Baseline, string Problem);
    public sealed record GuestAddress(string Address);
    public sealed record AiStatus(bool Connected, string Message);
    public sealed record AiRequest(string Endpoint, string Model, double Temperature, int MaxTokens, int TimeoutSeconds, string? ApiKey = null, string? Server = null);
    public sealed record AiView(string Endpoint, string Model, double Temperature, int MaxTokens, int TimeoutSeconds, bool HasApiKey, string Server, AiChoice[] Servers);
    public sealed record AiChoice(string Server, string Endpoint, bool HasApiKey);
    public sealed record RegisterRequest(string Name, string VmxPath, string Host, int Port, string User, string? KeyPath = null);
    /// <summary>The system being shown, and those with content to choose from.</summary>
    public sealed record SystemChoice(string Current, string[] Ready);
    public sealed record SystemStatus(bool VmrunFound, bool KeyExists, string KeyPath, string PublicKey, string DataDirectory, string SnapshotName);

    [JsonSerializable(typeof(JsonElement))]
    [JsonSerializable(typeof(bool))]
    [JsonSerializable(typeof(CaseFile))]
    [JsonSerializable(typeof(LogEvent[]))]
    [JsonSerializable(typeof(AttackPath[]))]
    [JsonSerializable(typeof(CheckBoard))]
    [JsonSerializable(typeof(BoardCheck))]
    [JsonSerializable(typeof(InvestigationList))]
    [JsonSerializable(typeof(CaseView))]
    [JsonSerializable(typeof(LogPage))]
    [JsonSerializable(typeof(StartInvestigation))]
    [JsonSerializable(typeof(SubmitInvestigation))]
    [JsonSerializable(typeof(QuestionRequest))]
    [JsonSerializable(typeof(ApiError))]
    [JsonSerializable(typeof(StartRequest))]
    [JsonSerializable(typeof(TextRequest))]
    [JsonSerializable(typeof(ConfirmRequest))]
    [JsonSerializable(typeof(InspectRequest))]
    [JsonSerializable(typeof(InspectResponse))]
    [JsonSerializable(typeof(RegisterRequest))]
    [JsonSerializable(typeof(SystemStatus))]
    [JsonSerializable(typeof(SystemChoice))]
    [JsonSerializable(typeof(LabRecord))]
    [JsonSerializable(typeof(LabRecord[]))]
    [JsonSerializable(typeof(Dashboard))]
    [JsonSerializable(typeof(ExerciseSummary[]))]
    [JsonSerializable(typeof(AttemptView))]
    [JsonSerializable(typeof(AttemptView[]))]
    [JsonSerializable(typeof(ProjectSummary[]))]
    [JsonSerializable(typeof(ProjectRequest))]
    [JsonSerializable(typeof(WrittenProject))]
    [JsonSerializable(typeof(CheckOutcome[]))]
    [JsonSerializable(typeof(Debrief))]
    [JsonSerializable(typeof(LabCheck))]
    [JsonSerializable(typeof(LabStatus))]
    [JsonSerializable(typeof(LabState[]))]
    [JsonSerializable(typeof(SimState))]
    [JsonSerializable(typeof(GuestAddress))]
    [JsonSerializable(typeof(AiStatus))]
    [JsonSerializable(typeof(DiscoveredVm[]))]
    [JsonSerializable(typeof(WalkView))]
    [JsonSerializable(typeof(WalkRequest))]
    [JsonSerializable(typeof(WalkSay))]
    [JsonSerializable(typeof(AiSettings))]
    [JsonSerializable(typeof(AiRequest))]
    [JsonSerializable(typeof(AiView))]
    [JsonSerializable(typeof(ServerReport))]
    [JsonSerializable(typeof(FoundServer[]))]
    [JsonSerializable(typeof(Review))]
    [JsonSerializable(typeof(HelperRequest))]
    [JsonSerializable(typeof(HelperContext))]
    [JsonSerializable(typeof(TutorMessage[]))]
    [JsonSerializable(typeof(ModelCapabilities))]
    [JsonSerializable(typeof(ModelList))]
    [JsonSerializable(typeof(Job[]))]
    [JsonSerializable(typeof(MachineReading))]
    [JsonSerializable(typeof(ModelRequest))]
    [JsonSerializable(typeof(InstanceRequest))]
    [JsonSerializable(typeof(FaultInfo[]))]
    [JsonSerializable(typeof(ProblemEntry[]))]
    [JsonSerializable(typeof(ProblemSearchRequest))]
    [JsonSerializable(typeof(ProblemSearchResult))]
    [JsonSerializable(typeof(RemovedProblem[]))]
    [JsonSerializable(typeof(NewProblem))]
    [JsonSerializable(typeof(RenameRequest))]
    [JsonSerializable(typeof(ChatSession[]))]
    [JsonSerializable(typeof(SessionView))]
    [JsonSerializable(typeof(StudioRequest))]
    [JsonSerializable(typeof(Draft))]
    [JsonSerializable(typeof(ModelTurn))]
    [JsonSerializable(typeof(InvestigationKind))]
[JsonSerializable(typeof(Shift))]
[JsonSerializable(typeof(ShiftView))]
[JsonSerializable(typeof(ShiftWork))]
[JsonSerializable(typeof(SubmitShift))]
[JsonSerializable(typeof(StartShift))]
[JsonSerializable(typeof(AlertHint))]
[JsonSerializable(typeof(ExplainRecord))]
[JsonSerializable(typeof(PlaceStory))]
[JsonSerializable(typeof(ReportCheck))]
[JsonSerializable(typeof(PlanShift))]
[JsonSerializable(typeof(ShiftPlan))]
[JsonSerializable(typeof(SocOverview))]
[JsonSerializable(typeof(TuningList))]
[JsonSerializable(typeof(RunTuning))]
[JsonSerializable(typeof(TuningResult))]
[JsonSerializable(typeof(ServerHealth))]
[JsonSerializable(typeof(PowerRequest))]
[JsonSerializable(typeof(RackState))]
[JsonSerializable(typeof(ScreenText))]
[JsonSerializable(typeof(Dictionary<string, string[]>))]
    [JsonSerializable(typeof(string))]
    [JsonSerializable(typeof(int))]
    [JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
    public sealed partial class AppJson : JsonSerializerContext;

    public partial class Program;
}
