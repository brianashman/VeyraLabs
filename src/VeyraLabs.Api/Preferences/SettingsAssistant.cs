using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Preferences;

/// <summary>
/// Turns "make the terminal text bigger" into proposed changes. The model is given the list of settings and the one
/// line the person typed, and nothing else: no ticket, log, terminal text or earlier conversation, so nothing they are
/// looking at can steer it. It can only name entries of the list, and each value is checked as any other change is.
/// It changes nothing itself.
/// </summary>
public sealed class SettingsAssistant(AiClient ai, Store store, SettingsService settings)
{
    public const int MaximumRequest = 200;
    private const int MostChanges = 6;

    public async Task<SettingsPlan> ProposeAsync(string? request, CancellationToken cancel)
    {
        request = (request ?? "").Trim();
        if (request.Length is 0 or > MaximumRequest || request.Contains('\n'))
            throw new LabException($"Say what to change in one line of up to {MaximumRequest} characters.");

        var model = store.AiSettings();
        var name = await ai.ResolveModelAsync(model, cancel);
        var values = settings.Values();
        var offered = SettingsRegistry.All.Where(s => s.Assistant).ToArray();

        var list = new StringBuilder();
        foreach (var s in offered)
        {
            var allowed = s.Type switch
            {
                "toggle" => "true or false",
                "number" => $"number {s.Min} to {s.Max}, step {s.Step}",
                _ => string.Join(", ", s.Options.Select(o => $"{o.Value.GetRawText()} = {o.Label}")),
            };
            list.Append($"{s.Id} | {s.Name}: {s.Description} | allowed: {allowed} | now: {values[s.Id].GetRawText()}\n");
        }
        var schema = new JsonObject
        {
            ["type"] = "object",
            ["additionalProperties"] = false,
            ["required"] = new JsonArray("changes"),
            ["properties"] = new JsonObject
            {
                ["changes"] = new JsonObject
                {
                    ["type"] = "array",
                    ["maxItems"] = MostChanges,
                    ["items"] = new JsonObject
                    {
                        ["type"] = "object",
                        ["additionalProperties"] = false,
                        ["required"] = new JsonArray("id", "value"),
                        ["properties"] = new JsonObject
                        {
                            ["id"] = new JsonObject { ["type"] = "string", ["enum"] = new JsonArray([.. offered.Select(s => (JsonNode)s.Id)]) },
                            ["value"] = new JsonObject { ["type"] = "string", ["description"] = "true, false, a number, or an allowed value, written as text" },
                        },
                    },
                },
            },
        };
        ChatMessage[] messages =
        [
            new("system", $"""
                You change the settings of an app for practicing IT. The user says what they want. Answer with JSON:
                changes, a list of id and value. Use only ids and allowed values from the list. Change only what was asked
                for. For "bigger" or "smaller", move one or two steps from the current value. If the message is not a
                request to change a setting, or no setting does it, return an empty list.

                Settings:
                {list}
                """),
            new("user", request),
        ];

        using var answer = await ai.CompleteJsonAsync(model, name, messages, "settings_changes", schema, cancel, think: false);
        var wanted = new Dictionary<string, JsonElement>();
        if (answer.RootElement.TryGetProperty("changes", out var changes) && changes.ValueKind == JsonValueKind.Array)
            foreach (var change in changes.EnumerateArray().Take(MostChanges))
                if (change.ValueKind == JsonValueKind.Object && change.TryGetProperty("id", out var id) && id.GetString() is { } key
                    && SettingsRegistry.Find(key) is { Assistant: true } setting && change.TryGetProperty("value", out var value))
                    wanted[key] = Typed(setting, value);
        return settings.Plan(wanted, lenient: true);
    }

    // A model often writes numbers and booleans as text, or a choice by its label.
    private static JsonElement Typed(Setting setting, JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.String) return value.Clone();
        var text = value.GetString()!.Trim().Trim('"');
        foreach (var option in setting.Options)
            if (text.Equals(option.Label, StringComparison.OrdinalIgnoreCase) || text == option.Value.ToString()) return option.Value;
        try
        {
            using var parsed = JsonDocument.Parse(text.ToLowerInvariant());
            return parsed.RootElement.Clone();
        }
        catch (JsonException) { return value.Clone(); }
    }
}
