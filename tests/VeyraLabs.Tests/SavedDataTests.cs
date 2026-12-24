using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Tests;

/// <summary>Delete data and Export progress must reach everything the app saves.</summary>
public sealed partial class SavedDataTests : IDisposable
{
    private readonly string _folder = Directory.CreateTempSubdirectory("veyralabs-saved-").FullName;

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();
        Directory.Delete(_folder, recursive: true);
    }

    private static string Repository()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (folder is not null && !File.Exists(Path.Combine(folder.FullName, "VeyraLabs.slnx"))) folder = folder.Parent;
        return folder?.FullName ?? throw new InvalidOperationException("The repository was not found.");
    }

    [Fact]
    public void Every_table_belongs_to_a_part_of_delete_data()
    {
        var path = Path.Combine(_folder, "a.db");
        _ = new Store(path);
        using var connection = new SqliteConnection($"Data Source={path}");
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'";
        using var reader = command.ExecuteReader();
        var tables = new List<string>();
        while (reader.Read()) tables.Add(reader.GetString(0));

        Assert.Empty(tables.Except(DataCleaner.Tables));
    }

    [GeneratedRegex(@"(?<!tag: )['`](veyralabs\.[A-Za-z0-9._-]*)")]
    private static partial Regex Literal();

    [GeneratedRegex(@"(?:localStorage|sessionStorage)\.setItem\(['`](?!veyralabs\.|\$\{)")]
    private static partial Regex Unnamed();

    [Fact]
    public void Every_browser_key_is_listed_in_kept_json()
    {
        var source = Path.Combine(Repository(), "web", "src");
        using var list = JsonDocument.Parse(File.ReadAllText(Path.Combine(source, "lib", "kept.json")));
        var keys = list.RootElement.EnumerateArray().Select(e => e.GetProperty("key").GetString()!).ToArray();
        var files = Directory.EnumerateFiles(source, "*.ts*", SearchOption.AllDirectories)
            .Select(f => (Name: Path.GetRelativePath(source, f), Text: File.ReadAllText(f))).ToArray();

        var missing = files.SelectMany(f => Literal().Matches(f.Text).Select(m => (f.Name, Key: m.Groups[1].Value)))
            // A base such as `veyralabs.secops` is listed as "veyralabs.secops.".
            .Where(found => !keys.Any(k => k == found.Key || k == found.Key + "." || (k.EndsWith('.') && found.Key.StartsWith(k))))
            .Select(found => $"{found.Key} in {found.Name}: add it to web/src/lib/kept.json");

        Assert.Empty(missing);
        Assert.DoesNotContain(files, f => Unnamed().IsMatch(f.Text));
    }

    [Fact]
    public async Task The_3D_places_travel_with_exported_progress_and_keep_what_is_already_there()
    {
        var library = new ExerciseLibrary();
        var from = new Store(Path.Combine(_folder, "from.db"));
        from.SavePreferences("""{"theme":"light","fieldOfView":90,"keyForward":"i"}""");
        var bytes = new ProgressTransfer(from, library).Export(new() { ["veyralabs.reports"] = "[]" });
        Assert.DoesNotContain("\"theme\"", Encoding.UTF8.GetString(bytes));

        var to = new Store(Path.Combine(_folder, "to.db"));
        to.SavePreferences("""{"keyForward":"z"}""");
        var result = await new ProgressTransfer(to, library).ImportAsync(new MemoryStream(bytes), CancellationToken.None);

        Assert.Equal("[]", result.Places!["veyralabs.reports"]);
        Assert.Equal(1, result.Settings);
        using var saved = JsonDocument.Parse(to.Preferences());
        Assert.Equal(90, saved.RootElement.GetProperty("fieldOfView").GetDouble());
        Assert.Equal("z", saved.RootElement.GetProperty("keyForward").GetString());
    }

    [Fact]
    public async Task A_version_1_file_is_still_read()
    {
        var store = new Store(Path.Combine(_folder, "old.db"));
        var old = """{"format":"veyralabs-progress","version":1,"exported":"2026-12-23T00:00:00+00:00","attempts":[],"questions":[],"lessons":[]}""";

        var result = await new ProgressTransfer(store, new ExerciseLibrary()).ImportAsync(new MemoryStream(Encoding.UTF8.GetBytes(old)), CancellationToken.None);

        Assert.Equal(new ImportResult(0, 0, 0, 0, 0), result);
    }
}
