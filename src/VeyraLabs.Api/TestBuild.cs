using System.Reflection;
using Microsoft.Data.Sqlite;

namespace VeyraLabs.Api;

/// <summary>
/// A version that is not released yet (its number ends in something like "-dev") keeps its own data and port, so
/// trying it can never change the progress the released app keeps. The first time, it starts from a copy of that.
/// </summary>
public static class TestBuild
{
    public const string Folder = "VeyraLabs-test";
    public const string Url = "http://localhost:5190";

    public static readonly bool Active = IsUnreleased(typeof(TestBuild).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion);

    // What follows "+" names the commit, and says nothing about whether it is released.
    public static bool IsUnreleased(string? version) => version?.Split('+')[0].Contains('-') == true;

    /// <summary>Copies the released app's data once. The original is only read.</summary>
    public static void Seed(string released, string test)
    {
        var from = Path.Combine(released, "veyralabs.db");
        var to = Path.Combine(test, "veyralabs.db");
        if (!File.Exists(from) || File.Exists(to)) return;
        Directory.CreateDirectory(test);
        // SQLite's own backup, so a copy made while the released app is running is still whole.
        var part = to + ".part";
        File.Delete(part);
        using (var source = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = from, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString()))
        using (var copy = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = part, Pooling = false }.ToString()))
        {
            source.Open();
            copy.Open();
            source.BackupDatabase(copy);
        }
        var keys = Path.Combine(released, "ssh");
        if (Directory.Exists(keys))
        {
            Directory.CreateDirectory(Path.Combine(test, "ssh"));
            foreach (var key in Directory.GetFiles(keys)) File.Copy(key, Path.Combine(test, "ssh", Path.GetFileName(key)), overwrite: true);
        }
        // Last, so a copy that was interrupted is made again.
        File.Move(part, to);
    }
}
