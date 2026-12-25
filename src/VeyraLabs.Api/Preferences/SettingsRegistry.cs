using System.Globalization;
using System.Text.Json;

namespace VeyraLabs.Api.Preferences;

public sealed record SettingOption(JsonElement Value, string Label);

/// <summary>
/// One setting. The whole list is web/src/lib/settings.json, which the pages and the server both read, so adding a
/// setting is adding one entry there. <c>Store</c> says where it is kept: empty for the preferences the web app
/// saves. <c>Confirm</c> marks a change that reaches VMs or the internet, which a person must agree to.
/// </summary>
public sealed record Setting(string Id, string Group, string Name, string Description, string Type, JsonElement Default,
    SettingOption[] Options, double Min, double Max, double Step, string Unit, string Store, bool Confirm, string Keywords,
    bool Assistant)
{
    /// <summary>The value in its stored form, or a plain refusal. Nothing outside the registry's limits gets through.</summary>
    public JsonElement Check(JsonElement value)
    {
        switch (Type)
        {
            case "toggle" when value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                return value;
            case "number" when value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number):
                var steps = (number - Min) / Step;
                if (number >= Min && number <= Max && Math.Abs(steps - Math.Round(steps)) < 1e-6) return value;
                break;
            case "key" when value.ValueKind == JsonValueKind.String && (value.GetString() is [>= 'a' and <= 'z'] || value.GetString() == "shift" && Default.GetString() == "shift"):
                return value;
            case "choice":
                foreach (var option in Options)
                    if (SettingsRegistry.Same(option.Value, value)) return option.Value;
                break;
            case "order" when value.ValueKind == JsonValueKind.String && Order(value.GetString()!) is { } order:
                return order;
        }
        throw new LabException($"{Name}: {Allowed()}.");
    }

    // The names given come first and the others follow as they were, so "put SOC first" needs only the one name. Kept
    // as one line of ids in full.
    private JsonElement? Order(string text)
    {
        var all = Options.Select(o => o.Value.GetString()!).ToArray();
        var named = new List<string>();
        foreach (var word in text.Split([' ', ','], StringSplitOptions.RemoveEmptyEntries))
        {
            var option = Options.FirstOrDefault(o => word.Equals(o.Value.GetString(), StringComparison.OrdinalIgnoreCase)
                || word.Equals(o.Label, StringComparison.OrdinalIgnoreCase));
            if (option is null || named.Contains(option.Value.GetString()!)) return null;
            named.Add(option.Value.GetString()!);
        }
        using var full = JsonDocument.Parse($"\"{string.Join(' ', named.Union(all))}\"");
        return full.RootElement.Clone();
    }

    public string Allowed() => Type switch
    {
        "toggle" => "choose on or off",
        "key" => Default.GetString() == "shift" ? "give shift or one letter from a to z" : "give one letter from a to z",
        "number" => string.Create(CultureInfo.InvariantCulture, $"choose {Min} to {Max} in steps of {Step}"),
        "order" => $"name each at most once, from {string.Join(", ", Options.Select(o => o.Label))}",
        _ => $"choose one of {string.Join(", ", Options.Select(o => o.Label))}",
    };

    /// <summary>A value as a person reads it.</summary>
    public string Text(JsonElement value) => Type switch
    {
        "toggle" => value.ValueKind == JsonValueKind.True ? "On" : "Off",
        "key" => value.GetString()!.ToUpperInvariant(),
        "choice" => Options.FirstOrDefault(o => SettingsRegistry.Same(o.Value, value))?.Label ?? value.ToString(),
        "order" => string.Join(", ", value.GetString()!.Split(' ').Select(id => Options.First(o => o.Value.GetString() == id).Label)),
        _ => Unit.Length == 0 ? value.ToString() : Unit is "%" or "×" ? $"{value}{Unit}" : $"{value} {Unit}",
    };
}

public static class SettingsRegistry
{
    public static readonly Setting[] All = Read();
    private static readonly Dictionary<string, Setting> ById = All.ToDictionary(s => s.Id);

    public static Setting? Find(string id) => ById.GetValueOrDefault(id);

    public static bool Same(JsonElement a, JsonElement b) => a.ValueKind == b.ValueKind && a.ValueKind switch
    {
        JsonValueKind.Number => a.GetDouble() == b.GetDouble(),
        JsonValueKind.String => a.GetString() == b.GetString(),
        JsonValueKind.True or JsonValueKind.False => true,
        _ => false,
    };

    // Read by hand, as Native AOT allows no reflection.
    private static Setting[] Read()
    {
        using var stream = typeof(SettingsRegistry).Assembly.GetManifestResourceStream("settings.json")!;
        using var json = JsonDocument.Parse(stream);
        return [.. json.RootElement.EnumerateArray().Select(s =>
        {
            string Word(string name) => s.TryGetProperty(name, out var v) ? v.GetString()! : "";
            double Number(string name) => s.TryGetProperty(name, out var v) ? v.GetDouble() : 0;
            bool Flag(string name) => s.TryGetProperty(name, out var v) && v.GetBoolean();
            SettingOption[] options = s.TryGetProperty("options", out var list)
                ? [.. list.EnumerateArray().Select(o => new SettingOption(o.GetProperty("value").Clone(), o.GetProperty("label").GetString()!))]
                : [];
            return new Setting(Word("id"), Word("group"), Word("name"), Word("description"), Word("type"), s.GetProperty("default").Clone(),
                options, Number("min"), Number("max"), Number("step"), Word("unit"), Word("store"), Flag("confirm"), Word("keywords"),
                !Flag("noAssistant"));
        })];
    }
}
