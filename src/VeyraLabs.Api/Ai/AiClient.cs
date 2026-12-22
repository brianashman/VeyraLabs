using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace VeyraLabs.Api.Ai;

/// <summary>Where and how to reach a model. Any OpenAI-compatible server works; LM Studio is the default.</summary>
public sealed record AiSettings(string Endpoint = "http://localhost:1234/v1", string Model = "", double Temperature = 0.2,
    int MaxTokens = 2000, int TimeoutSeconds = 180, string ApiKey = "")
{
    public AiSettings Validated()
    {
        if (!Uri.TryCreate(Endpoint?.Trim(), UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || uri.UserInfo.Length > 0)
            throw new LabException("The endpoint must be an http or https address, such as http://localhost:1234/v1.");
        if (Temperature is < 0 or > 2) throw new LabException("Temperature must be between 0 and 2.");
        if (MaxTokens is < 200 or > 32000) throw new LabException("Maximum output tokens must be between 200 and 32000.");
        if (TimeoutSeconds is < 10 or > 900) throw new LabException("The timeout must be between 10 and 900 seconds.");
        return this with { Endpoint = Endpoint!.Trim().TrimEnd('/'), Model = (Model ?? "").Trim(), ApiKey = (ApiKey ?? "").Trim() };
    }
}

public sealed record ChatMessage(string Role, string Content);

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

    public async Task<string> ResolveModelAsync(AiSettings settings, CancellationToken cancel) =>
        settings.Model.Length > 0 ? settings.Model
            : (await ListModelsAsync(settings, cancel)).FirstOrDefault() ?? throw new LabException("The AI server has no chat model available.", 502);

    private static JsonObject Body(AiSettings settings, string model, IEnumerable<ChatMessage> messages, bool stream) => new()
    {
        ["model"] = model,
        ["messages"] = new JsonArray(messages.Select(m => (JsonNode)new JsonObject { ["role"] = m.Role, ["content"] = m.Content }).ToArray()),
        ["temperature"] = settings.Temperature,
        ["max_tokens"] = settings.MaxTokens,
        ["stream"] = stream,
    };

    /// <summary>
    /// Asks for one JSON object. Uses the server's schema enforcement when it has it, and falls back
    /// to instructions alone when the model or server rejects it. The caller still validates the result.
    /// </summary>
    public async Task<JsonDocument> CompleteJsonAsync(AiSettings settings, string model, ChatMessage[] messages, string schemaName,
        JsonObject schema, CancellationToken cancel)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(settings.TimeoutSeconds));

        foreach (var enforce in new[] { true, false })
        {
            var body = Body(settings, model, messages, stream: false);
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
        [EnumeratorCancellation] CancellationToken cancel)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromSeconds(settings.TimeoutSeconds));
        using var response = await SendAsync(Request(settings, HttpMethod.Post, "/chat/completions", Body(settings, model, messages, stream: true)),
            HttpCompletionOption.ResponseHeadersRead, limit.Token, cancel);
        await RequireSuccessAsync(response, limit.Token);
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync(limit.Token));
        while (await reader.ReadLineAsync(limit.Token) is { } line)
        {
            if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
            var data = line[5..].Trim();
            if (data == "[DONE]") break;
            string? piece = null;
            using (var json = JsonDocument.Parse(data))
                if (json.RootElement.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0
                    && choices[0].TryGetProperty("delta", out var delta) && delta.TryGetProperty("content", out var content))
                    piece = content.GetString();
            if (!string.IsNullOrEmpty(piece)) yield return piece;
        }
    }

    private async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, HttpCompletionOption option,
        CancellationToken limit, CancellationToken caller)
    {
        try { return await _http.SendAsync(request, option, limit); }
        catch (HttpRequestException e)
        {
            throw new LabException($"Could not reach the AI server at {request.RequestUri?.GetLeftPart(UriPartial.Authority)}. " +
                                   $"In LM Studio, start the local server. ({e.Message})", 502);
        }
        catch (OperationCanceledException) when (!caller.IsCancellationRequested)
        {
            throw new LabException("The AI server took too long. Raise the timeout or pick a smaller model.", 504);
        }
    }

    private static async Task RequireSuccessAsync(HttpResponseMessage response, CancellationToken cancel)
    {
        if (response.IsSuccessStatusCode) return;
        var detail = await response.Content.ReadAsStringAsync(cancel);
        throw new LabException($"The AI server answered {(int)response.StatusCode}: {(detail.Length > 300 ? detail[..300] : detail)}", 502);
    }

    private static async Task<JsonDocument> ParseAsync(HttpResponseMessage response, CancellationToken cancel)
    {
        try { return JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancel)); }
        catch (JsonException) { throw new LabException("The AI server sent a reply that is not JSON.", 502); }
    }
}
