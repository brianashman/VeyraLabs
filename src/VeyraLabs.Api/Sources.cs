using System.Text.Json;

namespace VeyraLabs.Api;

/// <summary>
/// The page behind each explanation, read from content-checks.json: the first web address in an entry's source.
/// A piece with no address simply shows no link.
/// </summary>
public static class Sources
{
    private static readonly Dictionary<string, string> Links = Load();

    public static string Lesson(string id) => Links.GetValueOrDefault("lesson/" + id, "");

    /// <summary>Questions are recorded without the "bank." in front of their id. Others, such as recalls, have none.</summary>
    public static string Question(string id) =>
        id.StartsWith("bank.", StringComparison.Ordinal) ? Links.GetValueOrDefault("question/" + id[5..], "") : "";

    private static Dictionary<string, string> Load()
    {
        using var stream = typeof(Sources).Assembly.GetManifestResourceStream("content-checks.json")!;
        using var file = JsonDocument.Parse(stream);
        var links = new Dictionary<string, string>();
        foreach (var entry in file.RootElement.GetProperty("checked").EnumerateObject())
        {
            if (!entry.Value.TryGetProperty("source", out var source)) continue;
            var words = source.GetString()!.Split(' ');
            if (words.FirstOrDefault(w => w.StartsWith("https://", StringComparison.Ordinal)) is { } url)
                links[entry.Name] = url.TrimEnd(';', ',', '.');
        }
        return links;
    }
}
