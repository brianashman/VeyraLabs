using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace VeyraLabs.Api.Ai;

/// <summary>Where and how to reach a model. Any OpenAI-compatible server works; LM Studio is the default.</summary>
/// <summary>The address and key last saved for one of the choices: "lmstudio", "unsloth" or "other".</summary>
public sealed record SavedServer(string Server, string Endpoint, string ApiKey)
{
    public override string ToString() => $"SavedServer {{ Server = {Server}, Endpoint = {Endpoint} }}";
}

public sealed record AiSettings(string Endpoint = "http://localhost:1234/v1", string Model = "", double Temperature = 0.2,
    int MaxTokens = 2000, int TimeoutSeconds = 180, string ApiKey = "", string Server = "", SavedServer[]? Saved = null)
{
    public AiSettings Validated()
    {
        if (!Uri.TryCreate(Endpoint?.Trim(), UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || uri.UserInfo.Length > 0)
            throw new LabException("The endpoint must be an http or https address, such as http://localhost:1234/v1.");
        if (Temperature is < 0 or > 2) throw new LabException("Temperature must be between 0 and 2.");
        if (MaxTokens is < 200 or > 32000) throw new LabException("Maximum output tokens must be between 200 and 32000.");
        if (TimeoutSeconds is < 10 or > 900) throw new LabException("The timeout must be between 10 and 900 seconds.");
        var key = (ApiKey ?? "").Trim();
        if (key.Any(c => c is < '!' or > '~')) throw new LabException("The key holds a space or another character a key cannot have. Copy it again.");
        // Every one of these servers keeps its OpenAI-style paths under /v1, so a bare address means that.
        var address = uri.AbsolutePath == "/" && uri.Query.Length == 0 ? Endpoint!.Trim().TrimEnd('/') + "/v1" : Endpoint!.Trim().TrimEnd('/');
        return this with { Endpoint = address, Model = (Model ?? "").Trim(), ApiKey = key };
    }

    // A record prints all its parts, and the key must never reach a log that way.
    public override string ToString() => $"AiSettings {{ Endpoint = {Endpoint}, Model = {Model} }}";
}

/// <summary>Answered is the server's status code, or 0 when nothing answered.</summary>
public sealed class AiServerException(string message, int answered, int status = 502) : LabException(message, status)
{
    public int Answered { get; } = answered;
}

/// <summary>Image is a data URL. Only send one to a model that reports it can read pictures.</summary>
public sealed record ChatMessage(string Role, string Content, string Image = "");

/// <summary>
/// What a model can do beyond plain text, as its server reports it. When the server does not say
/// (<see cref="Known"/> is false), nothing extra is offered.
/// </summary>
public sealed record ModelCapabilities(string Model, bool Known, bool Vision, bool Thinking, int ContextLength);

/// <summary>A minimal OpenAI-compatible chat client with no tool calling: models only ever return text.</summary>
public sealed class AiClient(HttpMessageHandler handler)
{
    private readonly HttpClient _http = new(handler) { Timeout = System.Threading.Timeout.InfiniteTimeSpan };

    private static HttpRequestMessage Request(AiSettings settings, HttpMethod method, string path, JsonObject? body = null)
    {
        var request = new HttpRequestMessage(method, settings.Endpoint + path);
        if (settings.ApiKey.Length > 0) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey);
        if (body is not null) request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        return request;
    }

    public async Task<string[]> ListModelsAsync(AiSettings settings, CancellationToken cancel)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(15));
        using var response = await SendAsync(Request(settings, HttpMethod.Get, "/models"), HttpCompletionOption.ResponseContentRead, limit.Token, cancel);
        await RequireSuccessAsync(response, limit.Token);
        using var json = await ParseAsync(response, limit.Token);
        return json.RootElement.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array
            ? data.EnumerateArray().Select(m => m.TryGetProperty("id", out var id) ? id.GetString() : null)
                .OfType<string>().Where(id => !id.Contains("embed", StringComparison.OrdinalIgnoreCase)).ToArray()
            : throw new LabException("That server did not return a model list. Is the address an OpenAI-compatible /v1 endpoint?", 502);
    }

    /// <summary>
    /// The model to send a request to. LM Studio loads any model a request names, on top of what is already
    /// loaded, so only a loaded one is ever named. Other servers report no loaded state and are taken as they are.
    /// </summary>
    public async Task<string> ResolveModelAsync(AiSettings settings, CancellationToken cancel)
    {
        if (await KnownModelsAsync(settings, cancel) is { } models)
        {
            var (model, reason) = Choose(models, settings.Model);
            return model.Length > 0 ? model : throw new LabException(reason, 409);
        }
        return await PreferredModelAsync(settings, cancel);
    }

    /// <summary>The model that would be chosen, loaded or not. For asking about it, never for running it.</summary>
    public async Task<string> PreferredModelAsync(AiSettings settings, CancellationToken cancel)
    {
        if (settings.Model.Length > 0) return settings.Model;
        if (await KnownModelsAsync(settings, cancel) is { } models)
        {
            var chat = models.Where(m => !m.Embedding).ToArray();
            if ((chat.FirstOrDefault(m => m.Instances.Length > 0) ?? chat.FirstOrDefault()) is { } found) return found.Key;
        }
        return (await ListModelsAsync(settings, cancel)).FirstOrDefault() ?? throw new LabException("The AI server has no chat model available.", 502);
    }

    /// <summary>The loaded model AI features use, or why there is none. An empty choice means automatic.</summary>
    public static (string Model, string Reason) Choose(ModelInfo[] models, string chosen)
    {
        var loaded = models.Where(m => !m.Embedding && m.Instances.Length > 0).ToArray();
        if (chosen.Length == 0)
            return loaded.Length > 0 ? (loaded[0].Key, "") : ("", "No AI model is loaded. Load one from the model menu.");
        if (loaded.Any(m => m.Key == chosen || m.Instances.Contains(chosen))) return (chosen, "");
        var name = models.FirstOrDefault(m => m.Key == chosen)?.Name ?? chosen;
        return ("", $"{name} is not loaded. Load it from the model menu, or choose a loaded one.");
    }

    /// <summary>
    /// Which models are loaded, from LM Studio's own list or from a server that marks them in its model list, as
    /// Unsloth does, or lists the running ones, as Ollama does. Null when the server says neither.
    /// </summary>
    public async Task<ModelInfo[]?> KnownModelsAsync(AiSettings settings, CancellationToken cancel) =>
        await ManagedModelsAsync(settings, cancel) ?? await ReportedModelsAsync(settings, cancel);

    private async Task<ModelInfo[]?> ReportedModelsAsync(AiSettings settings, CancellationToken cancel)
    {
        using var listed = await TryGetAsync(settings, "/models", cancel);
        if (listed is null || Entries(listed, "data") is not { } data) return null;
        static ModelInfo Info(string id, bool loaded) =>
            new(id, id, 0, id.Contains("embed", StringComparison.OrdinalIgnoreCase), loaded ? [id] : [], 0);
        static string Name(JsonElement e, string property) =>
            e.TryGetProperty(property, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString()! : "";

        if (data.Any(e => e.TryGetProperty("loaded", out var l) && l.ValueKind is JsonValueKind.True or JsonValueKind.False))
            return data.Where(e => Name(e, "id").Length > 0)
                .Select(e => Info(Name(e, "id"), e.TryGetProperty("loaded", out var l) && l.ValueKind == JsonValueKind.True)).ToArray();

        using var running = await TryGetAsync(Root(settings), "/api/ps", cancel);
        if (running is null || Entries(running, "models") is not { } models) return null;
        var on = models.Select(e => Name(e, "name")).ToHashSet();
        return data.Where(e => Name(e, "id").Length > 0).Select(e => Info(Name(e, "id"), on.Contains(Name(e, "id")))).ToArray();
    }

    private static JsonElement[]? Entries(JsonDocument json, string name) =>
        json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.Object).ToArray() : null;

    // A question a server may not know: anything but a JSON answer means no.
    private async Task<JsonDocument?> TryGetAsync(AiSettings settings, string path, CancellationToken cancel)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(10));
        using var response = await SendAsync(Request(settings, HttpMethod.Get, path), HttpCompletionOption.ResponseContentRead, limit.Token, cancel);
        if (!response.IsSuccessStatusCode) return null;
        try { return JsonDocument.Parse(await response.Content.ReadAsStringAsync(limit.Token)); }
        catch (JsonException) { return null; }
    }

    // Checked again where the request is sent, so no caller can make the server load a model unasked.
    // True when the server is one that only reports what is loaded, not LM Studio.
    private async Task<bool> RequireLoadedAsync(AiSettings settings, string model, CancellationToken cancel)
    {
        var managed = await ManagedModelsAsync(settings, cancel);
        var models = managed ?? await ReportedModelsAsync(settings, cancel);
        if (models is not null && Choose(models, model) is { Model.Length: 0 } missing) throw new LabException(missing.Reason, 409);
        return managed is null && models is not null;
    }

    // LM Studio is told with reasoning_effort. Servers built on llama.cpp, such as Unsloth, read these instead.
    private static void NoThinking(JsonObject body, bool other)
    {
        body["reasoning_effort"] = "none";
        if (!other) return;
        body["enable_thinking"] = false;
        body["chat_template_kwargs"] = new JsonObject { ["enable_thinking"] = false };
    }

    private const string ThoughtTooLong = "The model used its whole reply limit on thinking. Raise the longest reply in Settings, or pick a model that thinks less.";

    private static bool Thought(JsonElement message) =>
        message.TryGetProperty("reasoning_content", out var r) && r.ValueKind == JsonValueKind.String && r.GetString()!.Length > 0;
    private static bool CutOff(JsonElement choice) =>
        choice.TryGetProperty("finish_reason", out var f) && f.ValueKind == JsonValueKind.String && f.GetString() == "length";

    private static JsonNode Message(ChatMessage m) => new JsonObject
    {
        ["role"] = m.Role,
        ["content"] = m.Image.Length == 0
            ? JsonValue.Create(m.Content)
            : new JsonArray(
                new JsonObject { ["type"] = "text", ["text"] = m.Content },
                new JsonObject { ["type"] = "image_url", ["image_url"] = new JsonObject { ["url"] = m.Image } }),
    };

    /// <summary>
    /// Asks the server what a model can do. LM Studio describes its models on its own API, next to the
    /// OpenAI-compatible one (newer versions at /api/v1/models, older at /api/v0/models).
    /// </summary>
    public async Task<ModelCapabilities> CapabilitiesAsync(AiSettings settings, string model, CancellationToken cancel)
    {
        var unknown = new ModelCapabilities(model, false, false, false, 0);
        var root = settings with { Endpoint = new Uri(settings.Endpoint).GetLeftPart(UriPartial.Authority) };
        foreach (var path in new[] { "/api/v1/models", "/api/v0/models" })
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
            limit.CancelAfter(TimeSpan.FromSeconds(10));
            using var response = await SendAsync(Request(root, HttpMethod.Get, path), HttpCompletionOption.ResponseContentRead, limit.Token, cancel);
            if (!response.IsSuccessStatusCode) continue;
            JsonDocument json;
            try { json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(limit.Token)); }
            catch (JsonException) { continue; }
            using (json)
                if (Describe(json.RootElement, model) is { } found) return found;
        }
        return unknown;
    }

    private static AiSettings Root(AiSettings settings) =>
        settings with { Endpoint = new Uri(settings.Endpoint).GetLeftPart(UriPartial.Authority) };

    /// <summary>Every model LM Studio has, loaded or not. Null when the server has no such API.</summary>
    public async Task<ModelInfo[]?> ManagedModelsAsync(AiSettings settings, CancellationToken cancel)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(10));
        using var response = await SendAsync(Request(Root(settings), HttpMethod.Get, "/api/v1/models"),
            HttpCompletionOption.ResponseContentRead, limit.Token, cancel);
        if (!response.IsSuccessStatusCode) return null;
        JsonDocument parsed;
        try { parsed = JsonDocument.Parse(await response.Content.ReadAsStringAsync(limit.Token)); }
        catch (JsonException) { return null; }
        using var json = parsed;
        if (json.RootElement.ValueKind != JsonValueKind.Object || !json.RootElement.TryGetProperty("models", out var list)
            || list.ValueKind != JsonValueKind.Array) return null;
        // A server that lists models without saying which are loaded has no loaded state to hold anyone to.
        if (list.GetArrayLength() > 0 && !list.EnumerateArray().Any(e => e.ValueKind == JsonValueKind.Object && e.TryGetProperty("loaded_instances", out _)))
            return null;

        static string Text(JsonElement e, string name) =>
            e.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString()! : "";

        return list.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.Object && Text(e, "key").Length > 0).Select(e =>
        {
            var instances = e.TryGetProperty("loaded_instances", out var l) && l.ValueKind == JsonValueKind.Array
                ? l.EnumerateArray().ToArray() : [];
            var context = instances.Length > 0 && instances[0].TryGetProperty("config", out var config)
                          && config.TryGetProperty("context_length", out var c) && c.TryGetInt32(out var tokens) ? tokens : 0;
            var bytes = e.TryGetProperty("size_bytes", out var s) && s.TryGetInt64(out var size) ? size : 0;
            var name = Text(e, "display_name");
            return new ModelInfo(Text(e, "key"), name.Length > 0 ? name : Text(e, "key"), bytes >> 20, Text(e, "type") == "embedding",
                instances.Select(i => Text(i, "id")).Where(id => id.Length > 0).ToArray(), context);
        }).ToArray();
    }

    public Task LoadModelAsync(AiSettings settings, string key) =>
        ManageAsync(settings, "/api/v1/models/load", new JsonObject { ["model"] = key });

    public Task UnloadModelAsync(AiSettings settings, string instanceId) =>
        ManageAsync(settings, "/api/v1/models/unload", new JsonObject { ["instance_id"] = instanceId });

    // Not tied to the page's request: leaving Settings must not abandon a model half loaded.
    private async Task ManageAsync(AiSettings settings, string path, JsonObject body)
    {
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(Math.Max(settings.TimeoutSeconds, 600)));
        using var response = await SendAsync(Request(Root(settings), HttpMethod.Post, path, body),
            HttpCompletionOption.ResponseContentRead, limit.Token, CancellationToken.None);
        await RequireSuccessAsync(response, limit.Token);
    }

    private static ModelCapabilities? Describe(JsonElement root, string model)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;
        static string Text(JsonElement e, string name) =>
            e.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString()! : "";
        static int Number(JsonElement e, string name) =>
            e.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.Number && p.TryGetInt32(out var n) ? n : 0;

        var newer = root.TryGetProperty("models", out var list);
        if (!newer && !root.TryGetProperty("data", out list)) return null;
        if (list.ValueKind != JsonValueKind.Array) return null;

        foreach (var entry in list.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.Object))
        {
            if (Text(entry, newer ? "key" : "id") != model) continue;
            if (!newer)
            {
                var type = Text(entry, "type");
                return type.Length == 0 ? null : new ModelCapabilities(model, true, type == "vlm", false, Number(entry, "max_context_length"));
            }
            if (!entry.TryGetProperty("capabilities", out var can) || can.ValueKind != JsonValueKind.Object) return null;
            var vision = can.TryGetProperty("vision", out var v) && v.ValueKind == JsonValueKind.True;
            // Thinking is only a choice when the model lets it be switched off as well as on.
            var thinking = can.TryGetProperty("reasoning", out var r) && r.ValueKind == JsonValueKind.Object
                           && r.TryGetProperty("allowed_options", out var options) && options.ValueKind == JsonValueKind.Array
                           && options.EnumerateArray().Any(o => o.ValueKind == JsonValueKind.String && o.GetString() == "off")
                           && options.GetArrayLength() > 1;
            return new ModelCapabilities(model, true, vision, thinking, Number(entry, "max_context_length"));
        }
        return null;
    }

    /// <summary>
    /// Has a model that is already loaded on this computer answer one token, so that the first real reply does not
    /// wait for it to wake. Never loads a model, never calls another computer, and says nothing when it fails.
    /// </summary>
    public async Task WarmUpAsync(AiSettings settings)
    {
        try
        {
            if (!new Uri(settings.Endpoint).IsLoopback) return;
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            if (await ManagedModelsAsync(settings, limit.Token) is not { } models || Choose(models, settings.Model) is not { Model.Length: > 0 } found) return;
            var body = Body(settings, found.Model, [new ChatMessage("user", "Hello")], stream: false);
            body["max_tokens"] = 1;
            body["reasoning_effort"] = "none";
            using var response = await SendAsync(Request(settings, HttpMethod.Post, "/chat/completions", body),
                HttpCompletionOption.ResponseContentRead, limit.Token, CancellationToken.None);
        }
        catch (Exception e) when (e is LabException or HttpRequestException or OperationCanceledException or JsonException or UriFormatException) { }
    }

    private static JsonObject Body(AiSettings settings, string model, IEnumerable<ChatMessage> messages, bool stream) => new()
    {
        ["model"] = model,
        ["messages"] = new JsonArray(messages.Select(Message).ToArray()),
        ["temperature"] = settings.Temperature,
        ["max_tokens"] = settings.MaxTokens,
        ["stream"] = stream,
    };

    /// <summary>
    /// Asks for one JSON object. Uses the server's schema enforcement when it has it, and falls back
    /// to instructions alone when the model or server rejects it. The caller still validates the result.
    /// </summary>
    public async Task<JsonDocument> CompleteJsonAsync(AiSettings settings, string model, ChatMessage[] messages, string schemaName,
        JsonObject schema, CancellationToken cancel, bool think = true)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(settings.TimeoutSeconds));
        var other = await RequireLoadedAsync(settings, model, limit.Token);

        foreach (var enforce in new[] { true, false })
        {
            var body = Body(settings, model, messages, stream: false);
            if (!think) NoThinking(body, other);
            if (enforce)
                body["response_format"] = new JsonObject
                {
                    ["type"] = "json_schema",
                    ["json_schema"] = new JsonObject { ["name"] = schemaName, ["strict"] = true, ["schema"] = schema.DeepClone() },
                };
            using var response = await SendAsync(Request(settings, HttpMethod.Post, "/chat/completions", body),
                HttpCompletionOption.ResponseContentRead, limit.Token, cancel);
            if (enforce && (int)response.StatusCode is 400 or 422) continue;
            await RequireSuccessAsync(response, limit.Token);
            using var json = await ParseAsync(response, limit.Token);
            var text = json.RootElement.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0
                       && choices[0].TryGetProperty("message", out var message) && message.TryGetProperty("content", out var content)
                ? content.GetString() ?? "" : "";
            if (ExtractObject(text) is { } result) return result;
            if (text.Length == 0 && choices.ValueKind == JsonValueKind.Array && choices.GetArrayLength() > 0 && CutOff(choices[0])
                && choices[0].TryGetProperty("message", out var spent) && Thought(spent))
                throw new LabException(ThoughtTooLong, 502);
            if (!enforce) break;
        }
        throw new LabException("The model did not return a usable answer. Try again, raise the output limit, or pick another model.", 502);
    }

    /// <summary>Finds the JSON object in a reply that may include reasoning or code fences around it.</summary>
    public static JsonDocument? ExtractObject(string text)
    {
        var thought = text.LastIndexOf("</think>", StringComparison.Ordinal);
        if (thought >= 0) text = text[(thought + 8)..];
        var start = text.IndexOf('{');
        var end = text.LastIndexOf('}');
        if (start < 0 || end <= start) return null;
        try { return JsonDocument.Parse(text[start..(end + 1)]); }
        catch (JsonException) { return null; }
    }

    /// <summary>Yields reply text as it is generated. Cancelling stops the request, and so the generation.</summary>
    public async IAsyncEnumerable<string> StreamAsync(AiSettings settings, string model, ChatMessage[] messages,
        [EnumeratorCancellation] CancellationToken cancel, bool think = true)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(settings.TimeoutSeconds));
        var other = await RequireLoadedAsync(settings, model, limit.Token);
        var body = Body(settings, model, messages, stream: true);
        if (!think) NoThinking(body, other);
        using var response = await SendAsync(Request(settings, HttpMethod.Post, "/chat/completions", body),
            HttpCompletionOption.ResponseHeadersRead, limit.Token, cancel);
        await RequireSuccessAsync(response, limit.Token);
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync(limit.Token));
        bool said = false, thought = false, cut = false;
        while (await reader.ReadLineAsync(limit.Token) is { } line)
        {
            // The limit is on silence: a model that thinks before it answers is still sending.
            limit.CancelAfter(TimeSpan.FromSeconds(settings.TimeoutSeconds));
            if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
            var data = line[5..].Trim();
            if (data == "[DONE]") break;
            string? piece = null;
            using (var json = ParseLine(data))
                if (json.RootElement.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0)
                {
                    cut |= CutOff(choices[0]);
                    if (choices[0].TryGetProperty("delta", out var delta))
                    {
                        thought |= Thought(delta);
                        if (delta.TryGetProperty("content", out var content)) piece = content.GetString();
                    }
                }
            if (string.IsNullOrEmpty(piece)) continue;
            said = true;
            yield return piece;
        }
        if (!said && thought && cut) throw new LabException(ThoughtTooLong, 502);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, HttpCompletionOption option,
        CancellationToken limit, CancellationToken caller)
    {
        try { return await _http.SendAsync(request, option, limit); }
        catch (HttpRequestException)
        {
            throw new AiServerException($"Could not reach the AI server at {request.RequestUri?.GetLeftPart(UriPartial.Authority)}. " +
                                   "Start it (in LM Studio, its local server), or check the address in Settings.", 0);
        }
        catch (OperationCanceledException) when (!caller.IsCancellationRequested)
        {
            throw new AiServerException("The AI server took too long to answer. Raise the timeout or pick a smaller model.", 0, 504);
        }
    }

    private static async Task RequireSuccessAsync(HttpResponseMessage response, CancellationToken cancel)
    {
        if (response.IsSuccessStatusCode) return;
        var detail = await response.Content.ReadAsStringAsync(cancel);
        // Some servers quote the key back when they refuse it.
        if (response.RequestMessage?.Headers.Authorization?.Parameter is { Length: > 0 } key) detail = detail.Replace(key, "(key)");
        var status = (int)response.StatusCode;
        throw new AiServerException(status is 401 or 403
            ? $"The AI server did not accept the key (error {status}). Check the key in Settings."
            : $"The AI server could not answer (error {status}).{LabException.Said("It", Reason(detail))} Try again or pick another model.", status);
    }

    // Servers explain a refusal as {"error":{"message":"..."}} or {"error":"..."}. Anything else is left out.
    private static string Reason(string body)
    {
        try
        {
            using var json = JsonDocument.Parse(body);
            if (json.RootElement.ValueKind != JsonValueKind.Object || !json.RootElement.TryGetProperty("error", out var error)) return "";
            if (error.ValueKind == JsonValueKind.Object && !error.TryGetProperty("message", out error)) return "";
            return error.ValueKind == JsonValueKind.String ? error.GetString() ?? "" : "";
        }
        catch (JsonException) { return ""; }
    }

    private static JsonDocument ParseLine(string data)
    {
        try { return JsonDocument.Parse(data); }
        catch (JsonException) { throw new LabException("The AI server sent a reply that Veyra Labs could not read. Check the address in Settings.", 502); }
    }

    private static async Task<JsonDocument> ParseAsync(HttpResponseMessage response, CancellationToken cancel)
    {
        try { return JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancel)); }
        catch (JsonException) { throw new LabException("The AI server sent a reply that Veyra Labs could not read. Check the address in Settings.", 502); }
    }
}
