using Microsoft.Data.Sqlite;
using VeyraLabs.Api;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Tests;

public sealed class UpgradeTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-upgrade-").FullName;

    public void Dispose() => Directory.Delete(_directory, recursive: true);

    /// <summary>
    /// The tables of the previous release, 0.4.0, with their columns in order. It adds rows by position, so after
    /// this version has opened the data each of these must be as it was. Bring this up to date after a release. A
    /// change that cannot keep it must first back the data up.
    /// </summary>
    private static readonly string[] Previous =
    [
        "attempts:id,exercise_id,exercise_version,seed,lab_id,status,started_at,ended_at,hypothesis,explanation,hints,score,resolved,xp,result_json,needs_restore,failure,save_name,saved_at,saved_running,box",
        "chat_messages:seq,session_id,role,content,image,draft_json,at",
        "chat_sessions:id,title,updated_at",
        "custom_exercises:id,json,hidden",
        "events:seq,attempt_id,at,action,result,failed",
        "hints:attempt_id,level,requested_at",
        "jobs:id,title,detail,step,started_at,ended_at,error",
        "lab_systems:lab_id,os",
        "labs:id,name,vmx_path,host,port,user,key_path,fingerprint,machine_id,bios_uuid,registered_at",
        "lesson_runs:seq,lesson_id,correct,total,at",
        "model_questions:seq,json",
        "question_answers:seq,question_id,skill,difficulty,correct,at,prompt,chosen,answer,source,hinted",
        "removed_exercises:id",
        "reviews:attempt_id,json",
        "settings:key,value",
        "shown_questions:question_id,turn",
        "sim_states:attempt_id,json",
        "tutor_messages:seq,attempt_id,role,content,at",
    ];

    private static List<string> Read(string path, string sql)
    {
        using var db = new SqliteConnection($"Data Source={path};Pooling=False");
        db.Open();
        using var command = db.CreateCommand();
        command.CommandText = sql;
        using var rows = command.ExecuteReader();
        var values = new List<string>();
        while (rows.Read()) values.Add(rows.GetString(0));
        return values;
    }

    [Fact]
    public void An_upgrade_that_stopped_half_way_is_finished_at_the_next_start()
    {
        var path = Path.Combine(_directory, "half.db");
        _ = new Store(path);
        // As left by 0.3.0 closing after the first of the three columns it added together.
        Read(path, "ALTER TABLE attempts DROP COLUMN box");
        Read(path, "ALTER TABLE attempts DROP COLUMN saved_running");
        Read(path, "ALTER TABLE attempts DROP COLUMN saved_at");

        var store = new Store(path);
        var attempt = new AttemptRecord
        {
            Id = "a", ExerciseId = "inventory-offline", ExerciseVersion = 1, Seed = 1, Status = "active", StartedAt = DateTimeOffset.UtcNow,
        };
        store.SaveAttempt(attempt);
        Assert.NotNull(store.FindAttempt("a"));
    }

    [Fact]
    public void The_previous_release_can_still_save_to_data_this_version_has_opened()
    {
        var path = Path.Combine(_directory, "veyralabs.db");
        _ = new Store(path);
        foreach (var table in Previous)
        {
            var (name, columns) = (table.Split(':')[0], table.Split(':')[1]);
            Assert.Equal(table, $"{name}:{string.Join(',', Read(path, $"SELECT name FROM pragma_table_info('{name}')"))}");
            Assert.NotEmpty(columns);
        }
    }

    [Theory]
    [InlineData("0.5.0-dev", true)]
    [InlineData("0.5.0-dev+abc123", true)]
    [InlineData("0.4.0+abc-123", false)]
    [InlineData("0.4.0", false)]
    [InlineData(null, false)]
    public void Only_a_version_with_a_suffix_counts_as_unreleased(string? version, bool unreleased) =>
        Assert.Equal(unreleased, TestBuild.IsUnreleased(version));

    [Fact]
    public void A_test_build_copies_the_released_data_once_and_leaves_it_alone()
    {
        var released = Path.Combine(_directory, "released");
        var test = Path.Combine(_directory, "test");
        Directory.CreateDirectory(Path.Combine(released, "ssh"));
        File.WriteAllText(Path.Combine(released, "ssh", "key"), "k");
        new Store(Path.Combine(released, "veyralabs.db")).SavePreferences("""{"system":"rocky"}""");
        var before = File.ReadAllBytes(Path.Combine(released, "veyralabs.db"));

        TestBuild.Seed(released, test);
        var copy = new Store(Path.Combine(test, "veyralabs.db"));
        Assert.Equal("rocky", copy.ChosenSystem());
        copy.SavePreferences("""{"system":"windows"}""");
        TestBuild.Seed(released, test);

        Assert.Equal("windows", copy.ChosenSystem());
        Assert.Equal(before, File.ReadAllBytes(Path.Combine(released, "veyralabs.db")));
        Assert.True(File.Exists(Path.Combine(test, "ssh", "key")));
    }
}
