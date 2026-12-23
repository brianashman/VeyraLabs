using System.Runtime.InteropServices.JavaScript;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

[assembly: System.Runtime.Versioning.SupportedOSPlatform("browser")]

namespace VeyraLabs.Demo;

internal static class Program
{
    private static void Main() { }
}

internal sealed record Started(string Id, string Title, string Category, int Difficulty, int Minutes, string Ticket, int Hints);
internal sealed record Way(string How, string When);
internal sealed record Result(ScoreCard Card, string RootCause, string[] Takeaways, Way[] Approaches);

[JsonSerializable(typeof(Started[]))]
[JsonSerializable(typeof(Started))]
[JsonSerializable(typeof(Result))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
internal sealed partial class DemoJson : JsonSerializerContext;

/// <summary>One visitor, one problem at a time. Everything happens in this browser tab.</summary>
public static partial class Demo
{
    /// <summary>The order they are offered in: easiest first.</summary>
    private static readonly string[] Ids = ["share-new-starter", "inventory-offline", "report-silent-failure"];

    private static readonly StringBuilder Output = new();
    private static ExerciseDefinition? _exercise;
    private static SimulatedLab? _lab;
    private static ITerminalSession? _terminal;
    private static bool _closed;
    private static int _hints, _columns = 80, _rows = 24;

    private static ExerciseDefinition Load(string id, int seed)
    {
        using var stream = typeof(Demo).Assembly.GetManifestResourceStream($"{id}.exercise.json")!;
        using var reader = new StreamReader(stream);
        var definition = JsonSerializer.Deserialize(ExerciseBases.Expand(reader.ReadToEnd()), DefinitionJson.Default.ExerciseDefinition)!;
        ExerciseLibrary.Validate(definition);
        return ExerciseLibrary.Instantiate(definition, seed);
    }

    private static Started Describe(ExerciseDefinition e) =>
        new(e.Id, e.Title, e.Category, e.Difficulty, e.EstimatedMinutes, e.Ticket, e.Hints.Length);

    [JSExport]
    public static string Problems() => JsonSerializer.Serialize(Ids.Select(id => Describe(Load(id, 0))).ToArray(), DemoJson.Default.StartedArray);

    /// <summary>Builds a fresh simulated server with the fault. The terminal's greeting is read with Write("").</summary>
    [JSExport]
    public static string Start(string id, int seed, int columns, int rows)
    {
        _terminal?.Dispose();
        _exercise = Load(id, seed);
        _lab = new SimulatedLab();
        foreach (var step in _exercise.Operations) _lab.Machine.Apply(step);
        (_hints, _columns, _rows) = (0, columns, rows);
        Output.Clear();
        Open();
        return JsonSerializer.Serialize(Describe(_exercise), DemoJson.Default.Started);
    }

    private static void Open()
    {
        _closed = false;
        _terminal = _lab!.OpenTerminalAsync(_columns, _rows, text => Output.Append(text), () => _closed = true, CancellationToken.None)
            .GetAwaiter().GetResult();
    }

    /// <summary>Gives the shell what was typed and returns what it printed.</summary>
    [JSExport]
    public static string Write(string data)
    {
        _terminal?.Write(data);
        // Leaving the only shell of a demo would strand the visitor, so another login starts on the same server.
        if (_closed) Open();
        var text = Output.ToString();
        Output.Clear();
        return text;
    }

    [JSExport]
    public static string Resize(int columns, int rows)
    {
        (_columns, _rows) = (columns, rows);
        _terminal?.Resize(columns, rows);
        return Write("");
    }

    /// <summary>The next hint, or nothing when there are no more.</summary>
    [JSExport]
    public static string Hint() => _exercise is null || _hints >= _exercise.Hints.Length ? "" : _exercise.Hints[_hints++];

    /// <summary>Checks the simulated server as it is now and scores it as the app does.</summary>
    [JSExport]
    public static string Submit()
    {
        // The simulator answers at once, so the check's task is already finished.
        var outcomes = LabChecks.RunAsync(_lab!, LinuxCatalog.Instance, _exercise!).GetAwaiter().GetResult();
        var card = Scoring.Score(_exercise!.Difficulty, outcomes, _hints, solvedBefore: false);
        var result = new Result(card, _exercise.RootCause, _exercise.Takeaways,
            _exercise.Approaches.Select(a => new Way(a.How, a.When)).ToArray());
        return JsonSerializer.Serialize(result, DemoJson.Default.Result);
    }
}
