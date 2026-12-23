using System.Text.Json;
using System.Text.Json.Nodes;

namespace VeyraLabs.Api.Exercises;

/// <summary>
/// Fills in an exercise that says "extends": "name" from Exercises/Bases/name.json. Anything the exercise states
/// wins. Three parts are combined instead: variables are added together; its operations run between the base's
/// "operations" and "after" (which is left out if the exercise sets the same operation itself); and its checks are
/// added to the base's, replacing one with the same id.
/// </summary>
public static class ExerciseBases
{
    public static string Expand(string json)
    {
        var options = new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true };
        if (JsonNode.Parse(json, documentOptions: options) is not JsonObject own || own["extends"]?.GetValue<string>() is not { } name) return json;
        var assembly = typeof(ExerciseBases).Assembly;
        using var stream = assembly.GetManifestResourceStream($"base/{name}.json")
            ?? throw new InvalidDataException($"Exercise '{own["id"]}' extends '{name}', which does not exist.");
        var result = JsonNode.Parse(stream, documentOptions: options)!.AsObject();

        var operations = Items(result, "operations").Concat(Items(own, "operations")).ToList();
        operations.AddRange(Items(result, "after").Where(a => !Items(own, "operations").Any(o => o["op"]?.ToString() == a["op"]?.ToString())));
        var checks = Items(result, "checks").ToList();
        foreach (var check in Items(own, "checks"))
        {
            var at = checks.FindIndex(c => c["id"]?.ToString() == check["id"]?.ToString());
            if (at < 0) checks.Add(check);
            else checks[at] = check;
        }
        var variables = new JsonObject();
        foreach (var source in new[] { result, own })
            foreach (var (key, value) in source["variables"]?.AsObject() ?? [])
                variables[key] = value?.DeepClone();

        foreach (var (key, value) in own) result[key] = value?.DeepClone();
        result.Remove("after");
        result["variables"] = variables;
        result["operations"] = new JsonArray([.. operations.Select(o => o.DeepClone())]);
        result["checks"] = new JsonArray([.. checks.Select(c => c.DeepClone())]);
        return result.ToJsonString();
    }

    private static IEnumerable<JsonNode> Items(JsonObject from, string key) => (from[key] as JsonArray)?.OfType<JsonNode>() ?? [];
}
