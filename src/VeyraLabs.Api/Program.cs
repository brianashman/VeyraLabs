using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using VeyraLabs.Api;
using VeyraLabs.Api.Labs;
using static VeyraLabs.Api.Streaming;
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

var builder = WebApplication.CreateSlimBuilder(args);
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
    if (await SecondCopy.StopsHereAsync(builder.Configuration["Urls"] ?? "http://localhost:5180", Console.WriteLine,
        builder.Configuration.GetValue("OpenBrowser", true) ? address => TryOpen(address) : null))
        return;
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
    catch (Exception e) when (!context.Response.HasStarted && e is not (OperationCanceledException or BadHttpRequestException))
    {
        app.Logger.LogError(e, "A request failed");
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await context.Response.WriteAsJsonAsync(new ApiError("Something went wrong, so that did not finish. Try again, and restart Veyra Labs if it happens again."), AppJson.Default.ApiError);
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

if (SingleFile.Active) app.UseWebFiles();
else
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

var api = app.MapGroup("/api");

api.MapDrills();
api.MapBuilding();
api.MapPlaceJobs();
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
api.MapPost("/progress/export", (Dictionary<string, string> places, ProgressTransfer progress) =>
    Results.File(progress.Export(places), "application/json", $"veyralabs-progress-{DateTime.Now:yyyy-MM-dd}.json"));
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
// Appearance choices live with the app's data, so they survive a cleared or different browser.
api.MapGet("/preferences", (Store store) => Results.Content(store.Preferences(), "application/json"));
api.MapPut("/preferences", async (JsonElement preferences, SettingsService settings, CancellationToken cancel) =>
{
    await settings.SavePagesAsync(preferences, false, cancel);
    return Results.NoContent();
});
api.MapPatch("/preferences", async (JsonElement preferences, SettingsService settings, CancellationToken cancel) =>
{
    await settings.SavePagesAsync(preferences, true, cancel);
    return Results.NoContent();
});

#if TEST_BUILD
// A test copy can keep a recording of how evenly a 3D place drew, for whoever is tuning it. A released version
// is compiled without this (VeyraLabs.Api.csproj).
api.MapPost("/recording", async (HttpRequest request) =>
{
    if (request.ContentLength is not (> 0 and < 4_000_000)) return Results.BadRequest();
    var folder = Directory.CreateDirectory(Path.Combine(dataDirectory, "recordings"));
    var file = Path.Combine(folder.FullName, $"frames-{DateTime.Now:yyyyMMdd-HHmmss}.json");
    await using (var to = File.Create(file)) await request.Body.CopyToAsync(to, request.HttpContext.RequestAborted);
    return Results.Text(file);
});
#endif

// What a second start asks, so it never waits on the internet.
api.MapGet("/running", Updates.Here);

// The pages ask when they open. Only a person's yes makes that reach the internet.
api.MapGet("/updates", (Updates updates, CancellationToken cancel) => updates.OpenAsync(cancel));
api.MapPost("/updates/check", (Updates updates, CancellationToken cancel) => updates.CheckAsync(cancel));
api.MapPut("/updates", (UpdateChoice r, Updates updates, CancellationToken cancel) => updates.ChooseAsync(r.Automatic, cancel));

api.MapAttempts();
api.MapDesk();
api.MapLabs(keyPath, dataDirectory);
api.MapAi();
api.MapStudio();
api.MapSettings();
api.MapVms();
api.MapGet("/activity", (JobLog log) => log.List());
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
        if (!TryOpen(url)) app.Logger.LogWarning("Open {Url} in your browser.", url);
    });
app.Run();

static bool TryOpen(string url)
{
    try
    {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        return true;
    }
    catch (Exception e) when (e is System.ComponentModel.Win32Exception or PlatformNotSupportedException)
    {
        return false;
    }
}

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
[JsonSerializable(typeof(Veyra.Labs.Simulated.DeskMachine))]
[JsonSerializable(typeof(Veyra.Labs.Simulated.DeskFile[]))]
[JsonSerializable(typeof(Veyra.Labs.Simulated.DeskText))]
[JsonSerializable(typeof(DeskRun))]
[JsonSerializable(typeof(DeskRan))]
[JsonSerializable(typeof(DeskSave))]
[JsonSerializable(typeof(DeskSaved))]
[JsonSerializable(typeof(Dictionary<string, string[]>))]
    [JsonSerializable(typeof(string))]
    [JsonSerializable(typeof(int))]
    [JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
    public sealed partial class AppJson : JsonSerializerContext;

    public partial class Program;
}
