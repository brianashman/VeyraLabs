using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Preferences;

/// <summary>One change as a person is shown it, before or after it is made.</summary>
public sealed record SettingChange(string Id, string Name, JsonElement From, JsonElement To, string FromText, string ToText, bool Confirm);
/// <summary><c>Skipped</c> explains what an imported file held that could not be used.</summary>
public sealed record SettingsPlan(SettingChange[] Changes, string[] Skipped, string Reply = "");
public sealed record SettingsValues(Dictionary<string, JsonElement> Values);
public sealed record SettingsChangeRequest(Dictionary<string, JsonElement> Changes, bool Confirmed = false, bool Lenient = false);
public sealed record SettingsAsk(string Request);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(SettingsPlan))]
[JsonSerializable(typeof(SettingsValues))]
[JsonSerializable(typeof(SettingsChangeRequest))]
[JsonSerializable(typeof(SettingsAsk))]
public sealed partial class SettingsJson : JsonSerializerContext;

/// <summary>
/// Reads and changes settings wherever each is kept. Every change is checked against the registry here, whoever asks
/// for it: a page, an imported file or the model. Grading, answers and progress are not settings, so none can reach them.
/// </summary>
public sealed class SettingsService(Store store, Provisioner vms, Updates updates)
{
    private readonly SemaphoreSlim _one = new(1, 1);

    public Dictionary<string, JsonElement> Values()
    {
        var saved = Saved();
        var ai = store.AiSettings();
        var idle = store.VmIdle();
        var limits = vms.Settings().Limits!;
        var writing = store.QuestionWriting();
        var update = store.UpdateState();
        return SettingsRegistry.All.ToDictionary(s => s.Id, s => s.Id switch
        {
            "aiTemperature" => Element(ai.Temperature),
            "aiMaxTokens" => Element(ai.MaxTokens),
            "aiTimeout" => Element(ai.TimeoutSeconds),
            "idleShutdown" => Element(idle.Enabled),
            "idleMinutes" => Element(idle.Minutes),
            "vmMemoryKeepGb" => Element(limits.MemoryKeepGb),
            "vmMemoryKeepPercent" => Element(limits.MemoryKeepPercent),
            "vmDiskKeepGb" => Element(limits.DiskKeepGb),
            "vmDiskKeepPercent" => Element(limits.DiskKeepPercent),
            "questionWriting" => Element(writing.Automatic),
            "questionMinutes" => Element(writing.Minutes),
            "updateChecks" => Element(update.Automatic == true),
            // A saved value the registry no longer allows reads as the default.
            _ => saved[s.Id] is { } node && Usable(s, Element(node)) is { } value ? value : s.Default,
        });
    }

    /// <summary>What would change. Strictly, one bad entry refuses them all; leniently, it is left out and named.</summary>
    public SettingsPlan Plan(IReadOnlyDictionary<string, JsonElement> changes, bool lenient = false)
    {
        var now = Values();
        var planned = new List<SettingChange>();
        var skipped = new List<string>();
        foreach (var (id, wanted) in changes)
        {
            try
            {
                var setting = SettingsRegistry.Find(id) ?? throw new LabException($"There is no setting called “{Cut(id)}”.");
                var value = setting.Check(wanted);
                if (!SettingsRegistry.Same(now[id], value))
                    planned.Add(new(id, setting.Name, now[id], value, setting.Text(now[id]), setting.Text(value), Confirms(setting, value)));
            }
            catch (LabException e) when (lenient) { skipped.Add(e.Message); }
        }
        return new([.. planned], [.. skipped]);
    }

    // Turning a check for updates off reaches nothing, so only turning it on asks.
    private static bool Confirms(Setting setting, JsonElement value) =>
        setting.Confirm && !(setting.Id == "updateChecks" && value.ValueKind == JsonValueKind.False);

    public async Task<SettingsPlan> ApplyAsync(IReadOnlyDictionary<string, JsonElement> changes, bool confirmed, CancellationToken cancel)
    {
        await _one.WaitAsync(cancel);
        try
        {
            var plan = Plan(changes);
            if (!confirmed && plan.Changes.Any(c => c.Confirm))
                throw new LabException("That change needs your confirmation.", 409);
            var to = plan.Changes.ToDictionary(c => c.Id, c => c.To);
            bool Kept(string where) => to.Keys.Any(id => SettingsRegistry.Find(id)!.Store == where);
            int Int(string id, int now) => to.TryGetValue(id, out var v) ? (int)v.GetDouble() : now;
            bool Bool(string id, bool now) => to.TryGetValue(id, out var v) ? v.GetBoolean() : now;

            if (Kept("ai"))
            {
                var ai = store.AiSettings();
                store.SaveAiSettings((ai with
                {
                    Temperature = to.TryGetValue("aiTemperature", out var t) ? Math.Round(t.GetDouble(), 1) : ai.Temperature,
                    MaxTokens = Int("aiMaxTokens", ai.MaxTokens),
                    TimeoutSeconds = Int("aiTimeout", ai.TimeoutSeconds),
                }).Validated());
            }
            if (Kept("idle"))
            {
                var idle = store.VmIdle();
                store.SaveVmIdle(new VmIdleSettings(Bool("idleShutdown", idle.Enabled), Int("idleMinutes", idle.Minutes)).Validated());
            }
            if (Kept("limits"))
            {
                var auto = vms.Settings();
                var limits = auto.Limits!;
                // No folders: they are kept as they were.
                vms.Save(new AutoVmSettings(auto.Enabled, Limits: new VmLimits(
                    Int("vmMemoryKeepGb", limits.MemoryKeepGb), Int("vmMemoryKeepPercent", limits.MemoryKeepPercent),
                    Int("vmDiskKeepGb", limits.DiskKeepGb), Int("vmDiskKeepPercent", limits.DiskKeepPercent))));
            }
            if (Kept("questions"))
            {
                var writing = store.QuestionWriting();
                store.SaveQuestionWriting(new WritingSetting(Bool("questionWriting", writing.Automatic), Int("questionMinutes", writing.Minutes)));
            }
            if (Kept("updates")) await updates.ChooseAsync(Bool("updateChecks", false), cancel);
            if (Kept(""))
            {
                var saved = Saved();
                // Marks the form as current, so the web app does not read it as an old one.
                saved["version"] ??= 2;
                foreach (var (id, value) in to)
                    if (SettingsRegistry.Find(id)!.Store.Length == 0) saved[id] = JsonNode.Parse(value.GetRawText());
                store.SavePreferences(saved.ToJsonString());
            }
            return plan;
        }
        finally { _one.Release(); }
    }

    /// <summary>
    /// What the pages keep for themselves: all of it, or with <paramref name="merge"/> only the keys they changed, so an
    /// older copy in one browser cannot undo a newer choice made elsewhere.
    /// </summary>
    public async Task SavePagesAsync(JsonElement preferences, bool merge, CancellationToken cancel)
    {
        if (preferences.ValueKind != JsonValueKind.Object) throw new LabException("Those are not preferences.");
        await _one.WaitAsync(cancel);
        try
        {
            var json = preferences.GetRawText();
            if (merge)
            {
                var saved = Saved();
                foreach (var key in preferences.EnumerateObject()) saved[key.Name] = JsonNode.Parse(key.Value.GetRawText());
                saved["version"] ??= 2;
                json = saved.ToJsonString();
            }
            if (json.Length > 16_000) throw new LabException("Those are not preferences.");
            store.SavePreferences(json);
        }
        finally { _one.Release(); }
    }

    private JsonObject Saved()
    {
        try { return JsonNode.Parse(store.Preferences()) as JsonObject ?? []; }
        catch (JsonException) { return []; }
    }

    private static JsonElement? Usable(Setting setting, JsonElement value)
    {
        try { return setting.Check(value); }
        catch (LabException) { return null; }
    }

    private static JsonElement Element(JsonNode node)
    {
        using var parsed = JsonDocument.Parse(node.ToJsonString());
        return parsed.RootElement.Clone();
    }
    private static JsonElement Element(bool value) => Element(JsonValue.Create(value));
    private static JsonElement Element(int value) => Element(JsonValue.Create(value));
    private static JsonElement Element(double value) => Element(JsonValue.Create(value));

    private static string Cut(string text) => text.Length > 40 ? text[..40] : text;
}
