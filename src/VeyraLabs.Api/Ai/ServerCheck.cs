namespace VeyraLabs.Api.Ai;

/// <summary>Problem is empty when all is well, else "unreachable", "key", "not-ai" or "no-model".</summary>
public sealed record ServerReport(bool Ok, string Problem, string Message, string[] Models);
public sealed record FoundServer(string Name, string Endpoint, bool NeedsKey, int Models);

/// <summary>Says in plain words whether an AI server can be used, and looks for servers on this computer.</summary>
public static class ServerCheck
{
    // The ports these servers start on unless told otherwise.
    private static readonly (string Name, string Endpoint)[] Usual =
    [
        ("LM Studio", "http://localhost:1234/v1"),
        ("Unsloth", "http://localhost:8888/v1"),
        ("Unsloth", "http://localhost:8000/v1"),
        ("Ollama", "http://localhost:11434/v1"),
    ];

    public static async Task<ServerReport> RunAsync(AiClient ai, AiSettings settings, CancellationToken cancel)
    {
        var server = new Uri(settings.Endpoint).GetLeftPart(UriPartial.Authority);
        try
        {
            var models = await ai.ListModelsAsync(settings, cancel);
            if (models.Length == 0) return new(false, "no-model", "The server answered, but it has no chat model. Download or load one in it.", []);
            if (await ai.KnownModelsAsync(settings, cancel) is { } known && AiClient.Choose(known, settings.Model) is { Model.Length: 0 } missing)
            {
                var loaded = known.Any(m => !m.Embedding && m.Instances.Length > 0);
                return new(false, "no-model", loaded ? missing.Reason : "The server is running, but no model is loaded. Load one, then test again.", models);
            }
            return new(true, "", $"Connected. {models.Length} chat model{(models.Length == 1 ? "" : "s")} found.", models);
        }
        catch (AiServerException e) when (e.Answered is 401 or 403)
        {
            return new(false, "key", settings.ApiKey.Length == 0
                ? "The server asks for a key. Paste the one it gave you."
                : "The server did not accept the key. Check that it was copied whole and is still valid.", []);
        }
        catch (AiServerException e) when (e.Answered is 0)
        {
            return new(false, "unreachable", $"Nothing answered at {server}. Start the server, and check the address and port.", []);
        }
        catch (LabException e)
        {
            return new(false, "not-ai", $"Something answered at {server}, but not like an AI server. {e.Message}", []);
        }
    }

    /// <summary>Asks each usual port for its models. No key is sent: a saved key belongs to one address only.</summary>
    public static async Task<FoundServer[]> FindAsync(AiClient ai, CancellationToken cancel)
    {
        var found = await Task.WhenAll(Usual.Select(async usual =>
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
            limit.CancelAfter(TimeSpan.FromSeconds(3));
            try
            {
                var models = await ai.ListModelsAsync(new AiSettings(usual.Endpoint), limit.Token);
                return new FoundServer(usual.Name, usual.Endpoint, false, models.Length);
            }
            catch (AiServerException e) when (e.Answered is 401) { return new FoundServer(usual.Name, usual.Endpoint, true, 0); }
            catch (LabException) { return null; }
            catch (OperationCanceledException) when (!cancel.IsCancellationRequested) { return null; }
        }));
        return [.. found.OfType<FoundServer>()];
    }
}
