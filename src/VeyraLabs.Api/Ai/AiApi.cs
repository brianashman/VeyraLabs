using VeyraLabs.Api.Data;
using static VeyraLabs.Api.Streaming;

namespace VeyraLabs.Api.Ai;

/// <summary>Addresses for the local AI model and the lab partner.</summary>
public static class AiApi
{
    public static void MapAi(this RouteGroupBuilder api)
    {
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
        api.MapGet("/helper/context", (string? attemptId, Helper helper) => helper.Context(attemptId));
        api.MapPost("/helper/chat", async (HelperRequest r, Helper helper, HttpContext context) =>
        {
            var prepared = await helper.PrepareAsync(r, context.RequestAborted);
            // What was looked up travels ahead of the answer, so the learner can see it.
            context.Response.Headers["X-Partner-Used"] = Uri.EscapeDataString(string.Join("\n", prepared.Used));
            await StreamText(context, helper.ReplyAsync(prepared, context.RequestAborted));
        });

        api.MapGet("/machine", (LocalModels models, CancellationToken cancel) => models.ReadAsync(cancel));
        api.MapGet("/ai/models", (LocalModels models, CancellationToken cancel) => models.ListAsync(cancel));
        api.MapPost("/ai/models/load", (ModelRequest r, LocalModels models) => models.LoadAsync(r.Model));
        api.MapPost("/ai/models/unload", (InstanceRequest r, LocalModels models) => models.UnloadAsync(r.InstanceId));
        api.MapGet("/ai/capabilities", (string? model, Studio studio, CancellationToken cancel) => studio.CapabilitiesAsync(model, cancel));
    }

    // An API key is write-only: it is never sent back to the browser, or to a different server than it was saved for.
    // Each choice of server keeps its own address and key, so switching back and forth loses nothing.
    private static AiSettings Merge(AiRequest r, AiSettings saved)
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
    private static string Authority(string endpoint) => new Uri(endpoint).GetLeftPart(UriPartial.Authority);
    // Someone who saved an address before there was a choice gets the one that fits it.
    private static string ChoiceOf(AiSettings s) => s.Server.Length > 0 ? s.Server
        : new Uri(s.Endpoint) is { IsLoopback: true, Port: var port } ? port switch { 1234 => "lmstudio", 8888 or 8000 => "unsloth", _ => "other" } : "other";
    private static SavedServer[] Choices(AiSettings s) =>
        [.. (s.Saved ?? []).Where(k => k.Server != ChoiceOf(s)), new SavedServer(ChoiceOf(s), s.Endpoint, s.ApiKey)];
    private static AiView Show(AiSettings s) => new(s.Endpoint, s.Model, s.Temperature, s.MaxTokens, s.TimeoutSeconds, s.ApiKey.Length > 0, ChoiceOf(s),
        [.. Choices(s).Select(k => new AiChoice(k.Server, k.Endpoint, k.ApiKey.Length > 0))]);
}
