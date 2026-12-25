using System.Text;
using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class ProgressTransferTests : IDisposable
{
    private readonly string _folder = Directory.CreateTempSubdirectory("veyralabs-progress-").FullName;
    private readonly ExerciseLibrary _library = new();

    public void Dispose() => Directory.Delete(_folder, recursive: true);

    private Store New(string name) => new(Path.Combine(_folder, name + ".db"));

    private static Task<ImportResult> Import(Store store, ExerciseLibrary library, byte[] bytes) =>
        new ProgressTransfer(store, library).ImportAsync(new MemoryStream(bytes), CancellationToken.None);

    private byte[] Exported()
    {
        var store = New("from");
        var now = DateTimeOffset.UtcNow;
        var card = new ScoreCard(true, 100, 75, [new("a", "Fixed", true, false)], [new("Success", 100)]);
        store.SaveAttempt(new AttemptRecord
        {
            Id = new string('a', 32), ExerciseId = "backup-not-running", ExerciseVersion = 1, Seed = 5, Status = "completed",
            StartedAt = now.AddMinutes(-5), EndedAt = now, Score = 100, Resolved = true, Xp = 75, Explanation = "why",
            ResultJson = System.Text.Json.JsonSerializer.Serialize(new Debrief(card, "cause", ["learn"], ["systemd"]), AppJson.Default.Debrief),
        });
        store.SaveHint(new(new string('a', 32), 1, now));
        store.AddEvent(new string('a', 32), "Submitted", "Passed.");
        store.AddQuestionAnswer(new QuestionAnswer("bank.one", "systemd", 1, true, now, "p", "c", "c", "built in"));
        store.AddLessonRun(new LessonRun("services", 4, 4, now));
        return new ProgressTransfer(store, _library).Export();
    }

    [Fact]
    public async Task Exported_progress_comes_back_once()
    {
        var bytes = Exported();
        var to = New("to");

        Assert.Equal(new ImportResult(1, 1, 1, 0, 0), await Import(to, _library, bytes));
        var attempt = Assert.Single(to.Attempts());
        Assert.Equal((100, 75, true), (attempt.Score, attempt.Xp, attempt.Resolved));
        Assert.Contains("\"rootCause\"", attempt.ResultJson);
        Assert.Single(to.Hints(attempt.Id));
        Assert.Single(to.Events(attempt.Id));

        Assert.Equal(new ImportResult(0, 0, 0, 3, 0), await Import(to, _library, bytes));
        Assert.Single(to.Attempts());
        Assert.Single(to.QuestionAnswers());
    }

    // A file names a setting by its id, never by the group it is listed under, so renaming a group cannot lose one.
    [Fact]
    public async Task Settings_exported_while_the_office_group_was_called_Night_office_all_come_back()
    {
        var old = Encoding.UTF8.GetBytes("""
            {"format":"veyralabs-progress","version":2,"exportedAt":"2026-12-20T10:00:00+00:00","attempts":[],"questions":[],"lessons":[],"places":{},
             "settings":{"nightView":"plain","nightStart":"window","nightFps":true,"consequences":"off"}}
            """);
        var to = New("to");

        await Import(to, _library, old);

        var saved = System.Text.Json.Nodes.JsonNode.Parse(to.Preferences())!;
        Assert.Equal(("plain", "window", true, "off"), ((string)saved["nightView"]!, (string)saved["nightStart"]!, (bool)saved["nightFps"]!, (string)saved["consequences"]!));
    }

    [Fact]
    public async Task An_import_that_is_cut_off_leaves_nothing_half_there()
    {
        var bytes = Exported();
        var to = New("cut");
        // Stands in for the app stopping between the rows of one attempt.
        void Sql(string sql)
        {
            using var db = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={Path.Combine(_folder, "cut.db")};Pooling=False");
            db.Open();
            using var command = db.CreateCommand();
            command.CommandText = sql;
            command.ExecuteNonQuery();
        }
        Sql("CREATE TRIGGER stop BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'stopped'); END");
        await Assert.ThrowsAnyAsync<Exception>(() => Import(to, _library, bytes));
        Assert.Empty(to.Attempts());
        Assert.Empty(to.Hints(new string('a', 32)));

        Sql("DROP TRIGGER stop");
        Assert.Equal(new ImportResult(1, 1, 1, 0, 0), await Import(to, _library, bytes));
        Assert.Single(to.Events(new string('a', 32)));
    }

    [Theory]
    [InlineData("\"format\":\"veyralabs-progress\"", "\"format\":\"something\"")]
    [InlineData("\"version\":2", "\"version\":3")]
    [InlineData("\"score\":100", "\"score\":101")]
    [InlineData("\"xp\":75", "\"xp\":999999")]
    [InlineData("\"status\":\"completed\"", "\"status\":\"active\"")]
    [InlineData("\"seed\":5", "\"seed\":5,\"labId\":\"x\"")]
    [InlineData("\"seed\":5", "\"seed\":5,\"seed\":6")]
    [InlineData("\"seed\":5,", "")]
    [InlineData("\"explanation\":\"why\"", "\"explanation\":null")]
    [InlineData("\"lessonId\":\"services\"", "\"lessonId\":\"../../x\"")]
    [InlineData("\"lessons\":[", "\"lessons\":[null,")]
    [InlineData("\"id\":\"aaaa", "\"id\":\"zzzz")]
    public async Task A_changed_file_is_refused_whole(string from, string to)
    {
        var text = Encoding.UTF8.GetString(Exported());
        Assert.Contains(from, text);
        var store = New("to");

        await Assert.ThrowsAsync<LabException>(() => Import(store, _library, Encoding.UTF8.GetBytes(text.Replace(from, to))));

        Assert.Empty(store.Attempts());
        Assert.Empty(store.QuestionAnswers());
        Assert.Empty(store.LessonRuns());
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("{}")]
    [InlineData("not json")]
    public async Task Other_files_are_refused(string text) =>
        await Assert.ThrowsAsync<LabException>(() => Import(New("to"), _library, Encoding.UTF8.GetBytes(text)));

    [Fact]
    public async Task An_oversized_file_is_refused() =>
        await Assert.ThrowsAsync<LabException>(() => Import(New("to"), _library, new byte[ProgressTransfer.MaxBytes + 1]));

    [Fact]
    public async Task Work_on_an_unknown_problem_is_left_out()
    {
        var text = Encoding.UTF8.GetString(Exported()).Replace("backup-not-running", "made-elsewhere");
        var store = New("to");

        Assert.Equal(1, (await Import(store, _library, Encoding.UTF8.GetBytes(text))).Unknown);
        Assert.Empty(store.Attempts());
    }
}
