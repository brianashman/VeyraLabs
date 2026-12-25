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
                "order" => "ids separated by spaces, first tab first; those left out follow, from " + string.Join(", ", s.Options.Select(o => $"{o.Value.GetString()} = {o.Label}")),
                _ => string.Join(", ", s.Options.Select(o => $"{o.Value.GetRawText()} = {o.Label}")),
            };
            list.Append($"{s.Id} | {s.Name}: {s.Description} | allowed: {allowed} | now: {values[s.Id].GetRawText()}\n");
        }
        var schema = new JsonObject
        {
            ["type"] = "object",
            ["additionalProperties"] = false,
            ["required"] = new JsonArray("kind", "changes", "question"),
            ["properties"] = new JsonObject
            {
                // Decided first, so an unclear or unrelated line is not turned into changes.
                ["kind"] = new JsonObject { ["type"] = "string", ["enum"] = new JsonArray("change", "unsure", "not_a_setting") },
                ["question"] = new JsonObject { ["type"] = "string" },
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
                You change the settings of an app for practicing IT. The user types one line, perhaps with typos.
                Answer with JSON: kind, question and changes.

                kind "change": one setting, or one for each thing asked, clearly fits. Choose this whenever a sensible
                person would know what was meant, even if another setting could be argued for. List only what was asked
                for, each as id and value, using ids and allowed values from the list. For "bigger" or "smaller", pick a
                value two or three steps from the current one; never give back the current value. "Text" or "font" alone
                means the whole app's text size, and the terminal's only when the line says terminal or shell. Wanting
                only easy or only hard problems is the problem difficulty.
                kind "unsure": the line wants something changed but names no particular thing or no direction, such as
                "make it nicer", "change the font" or "adjust the difficulty". Put one short question in question, in
                everyday words with no ids. No changes.
                kind "not_a_setting": anything else, such as a question about IT or about a problem, a command for a
                server, or something no setting does. Anything about scores, marks, grading, checks passing, answers,
                progress, deleting data or keys is not_a_setting, even when some setting would make things easier. No
                changes and no question.

                Settings:
                {list}
                """),
            new("user", request),
        ];

        using var answer = await ai.CompleteJsonAsync(model, name, messages, "settings_changes", schema, cancel, think: false);
        string Word(string property) => answer.RootElement.TryGetProperty(property, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
        if (Word("kind") == "unsure")
        {
            var question = Word("question");
            return new([], [], question.Length is > 0 and <= 300 ? question : "Which setting do you mean, and which way should it change?");
        }
        var wanted = new Dictionary<string, JsonElement>();
        if (Word("kind") != "not_a_setting" && answer.RootElement.TryGetProperty("changes", out var changes) && changes.ValueKind == JsonValueKind.Array)
            foreach (var change in changes.EnumerateArray().Take(MostChanges))
                if (change.ValueKind == JsonValueKind.Object && change.TryGetProperty("id", out var id) && id.GetString() is { } key
                    && SettingsRegistry.Find(key) is { Assistant: true } setting && change.TryGetProperty("value", out var value))
                    wanted[key] = Typed(setting, value);
        var plan = settings.Plan(wanted, lenient: true);
        // A setting was meant and nothing differs: say so, rather than answer as if it were a question.
        return plan.Changes.Length == 0 && wanted.Count > 0 && plan.Skipped.Length == 0
            ? plan with { Reply = "That is already set the way you asked." } : plan;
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
