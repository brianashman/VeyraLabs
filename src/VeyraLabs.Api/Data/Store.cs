using VeyraLabs.Api.Services;
using System.Globalization;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Api.Data;

public sealed record LabRecord(string Id, string Name, string VmxPath, string Host, int Port, string User, string KeyPath,
    string Fingerprint, string MachineId, string BiosUuid, DateTimeOffset RegisteredAt)
{
    public string Os { get; init; } = OperatingSystems.Linux;
}

public sealed record AttemptRecord
{
    public required string Id { get; init; }
    public required string ExerciseId { get; init; }
    public required int ExerciseVersion { get; init; }
    public required int Seed { get; init; }
    /// <summary>Null means the simulated environment.</summary>
    public string? LabId { get; init; }
    /// <summary>preparing, active, paused (saved, but not on the VM), completed, abandoned or failed.</summary>
    public required string Status { get; init; }
    public required DateTimeOffset StartedAt { get; init; }
    public DateTimeOffset? EndedAt { get; init; }
    public string Hypothesis { get; init; } = "";
    public string Explanation { get; init; } = "";
    /// <summary>Chosen at the start: hints and checking work with nothing written.</summary>
    public bool WritingOptional { get; init; }
    public int Hints { get; init; }
    public int? Score { get; init; }
    public bool Resolved { get; init; }
    public int Xp { get; init; }
    public string ResultJson { get; init; } = "";
    public bool NeedsRestore { get; init; }
    /// <summary>Why the environment could not be set up, for failed attempts.</summary>
    public string Failure { get; init; } = "";
    /// <summary>The VMware snapshot holding a saved problem on a real VM. Empty when there is none.</summary>
    public string SaveName { get; init; } = "";
    public DateTimeOffset? SavedAt { get; init; }
    /// <summary>Whether the practice service was running when saved, because a saved VM starts up again from powered off.</summary>
    public bool SavedRunning { get; init; }
    /// <summary>The container inside the lab VM that holds this problem. Empty when it uses the whole VM or is simulated.</summary>
    public string Box { get; init; } = "";
}

/// <summary>Something done on an attempt and what came of it, for the History page.</summary>
public sealed record AttemptEvent(DateTimeOffset At, string Action, string Result, bool Failed);

public sealed record HintRecord(string AttemptId, int Level, DateTimeOffset RequestedAt);

public sealed record ChatSession(string Id, string Title, DateTimeOffset UpdatedAt);

public sealed record StoredMessage(long Seq, string Role, string Content, string Image, string DraftJson, DateTimeOffset At);

/// <summary>SQLite persistence. Hand-written SQL keeps it small and Native AOT friendly.</summary>
public sealed class Store
{
    private readonly string _connection;

    /// <summary>Waiting for the disk after every write. Only the tests turn it off: their databases are thrown away.</summary>
    public static bool FlushEveryWrite { get; set; } = true;

    public Store(string databasePath)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(databasePath))!);
        _connection = new SqliteConnectionStringBuilder { DataSource = databasePath, Pooling = false }.ToString();
        Execute("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS attempts(
                id TEXT PRIMARY KEY, exercise_id TEXT NOT NULL, exercise_version INTEGER NOT NULL, seed INTEGER NOT NULL,
                lab_id TEXT, status TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT, hypothesis TEXT NOT NULL,
                explanation TEXT NOT NULL, hints INTEGER NOT NULL, score INTEGER, resolved INTEGER NOT NULL,
                xp INTEGER NOT NULL, result_json TEXT NOT NULL, needs_restore INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS hints(attempt_id TEXT NOT NULL, level INTEGER NOT NULL, requested_at TEXT NOT NULL,
                PRIMARY KEY(attempt_id, level));
            CREATE TABLE IF NOT EXISTS labs(
                id TEXT PRIMARY KEY, name TEXT NOT NULL, vmx_path TEXT NOT NULL, host TEXT NOT NULL, port INTEGER NOT NULL,
                user TEXT NOT NULL, key_path TEXT NOT NULL, fingerprint TEXT NOT NULL, machine_id TEXT NOT NULL,
                bios_uuid TEXT NOT NULL, registered_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS reviews(attempt_id TEXT PRIMARY KEY, json TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS tutor_messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, attempt_id TEXT NOT NULL,
                role TEXT NOT NULL, content TEXT NOT NULL, at TEXT NOT NULL);
            """);
        // Added after the first release, so existing databases gain it here.
        if (!Query("SELECT name FROM pragma_table_info('attempts')", r => r.GetString(0)).Contains("failure"))
            Execute("ALTER TABLE attempts ADD COLUMN failure TEXT NOT NULL DEFAULT ''");
        if (!Query("SELECT name FROM pragma_table_info('attempts')", r => r.GetString(0)).Contains("save_name"))
            Execute("""
                ALTER TABLE attempts ADD COLUMN save_name TEXT NOT NULL DEFAULT '';
                ALTER TABLE attempts ADD COLUMN saved_at TEXT;
                ALTER TABLE attempts ADD COLUMN saved_running INTEGER NOT NULL DEFAULT 0;
                """);
        if (!Query("SELECT name FROM pragma_table_info('attempts')", r => r.GetString(0)).Contains("box"))
            Execute("ALTER TABLE attempts ADD COLUMN box TEXT NOT NULL DEFAULT ''");
        // Apart from the attempts table: earlier versions add a row by position, and a new column would stop them.
        Execute("CREATE TABLE IF NOT EXISTS writing_optional(attempt_id TEXT PRIMARY KEY)");
        Execute("""
            CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, title TEXT NOT NULL, detail TEXT NOT NULL, step TEXT NOT NULL,
                started_at TEXT NOT NULL, ended_at TEXT NOT NULL, error TEXT NOT NULL)
            """);
        // Apart from the labs table, so an earlier version of the app can still save and read its labs.
        Execute("CREATE TABLE IF NOT EXISTS lab_systems(lab_id TEXT PRIMARY KEY, os TEXT NOT NULL)");
        Execute("CREATE TABLE IF NOT EXISTS sim_states(attempt_id TEXT PRIMARY KEY, json TEXT NOT NULL)");
        Execute("CREATE TABLE IF NOT EXISTS night_racks(server TEXT PRIMARY KEY, json TEXT NOT NULL)");
        Execute("""
            CREATE TABLE IF NOT EXISTS chat_sessions(id TEXT PRIMARY KEY, title TEXT NOT NULL, updated_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS chat_messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL,
                role TEXT NOT NULL, content TEXT NOT NULL, image TEXT NOT NULL, draft_json TEXT NOT NULL, at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS custom_exercises(id TEXT PRIMARY KEY, json TEXT NOT NULL, hidden INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS removed_exercises(id TEXT PRIMARY KEY);
            """);
        Execute("""
            CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, attempt_id TEXT NOT NULL,
                at TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL, failed INTEGER NOT NULL)
            """);
        Execute("""
            CREATE TABLE IF NOT EXISTS question_answers(seq INTEGER PRIMARY KEY AUTOINCREMENT, question_id TEXT NOT NULL,
                skill TEXT NOT NULL, difficulty INTEGER NOT NULL, correct INTEGER NOT NULL, at TEXT NOT NULL,
                prompt TEXT NOT NULL, chosen TEXT NOT NULL, answer TEXT NOT NULL, source TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS shown_questions(question_id TEXT PRIMARY KEY, turn INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS model_questions(seq INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS lesson_runs(seq INTEGER PRIMARY KEY AUTOINCREMENT, lesson_id TEXT NOT NULL,
                correct INTEGER NOT NULL, total INTEGER NOT NULL, at TEXT NOT NULL);
            """);
        if (!Query("SELECT name FROM pragma_table_info('question_answers')", r => r.GetString(0)).Contains("hinted"))
            Execute("ALTER TABLE question_answers ADD COLUMN hinted INTEGER NOT NULL DEFAULT 0");
    }

    public void SaveAttempt(AttemptRecord a) => Execute("""
        INSERT INTO attempts VALUES($id,$ex,$ver,$seed,$lab,$status,$start,$end,$hyp,$exp,$hints,$score,$resolved,$xp,$result,$restore,$failure,$save,$savedAt,$running,$box)
        ON CONFLICT(id) DO UPDATE SET status=$status, ended_at=$end, hypothesis=$hyp, explanation=$exp, hints=$hints,
            score=$score, resolved=$resolved, xp=$xp, result_json=$result, needs_restore=$restore, failure=$failure, save_name=$save, saved_at=$savedAt, saved_running=$running, box=$box;
        INSERT OR IGNORE INTO writing_optional SELECT $id WHERE $optional
        """,
        ("$id", a.Id), ("$ex", a.ExerciseId), ("$ver", a.ExerciseVersion), ("$seed", a.Seed), ("$lab", a.LabId), ("$status", a.Status),
        ("$start", Text(a.StartedAt)), ("$end", a.EndedAt is { } end ? Text(end) : null), ("$hyp", a.Hypothesis), ("$exp", a.Explanation),
        ("$hints", a.Hints), ("$score", a.Score), ("$resolved", a.Resolved), ("$xp", a.Xp), ("$result", a.ResultJson), ("$restore", a.NeedsRestore),
        ("$failure", a.Failure),
        ("$save", a.SaveName), ("$savedAt", a.SavedAt is { } saved ? Text(saved) : null), ("$running", a.SavedRunning), ("$box", a.Box), ("$optional", a.WritingOptional));

    // One column each, and only while the attempt is open: writing the whole row from an earlier read could reopen one that
    // has just been finished.
    public bool SaveHypothesis(string id, string hypothesis) =>
        Execute("UPDATE attempts SET hypothesis=$h WHERE id=$id AND status='active'", ("$id", id), ("$h", hypothesis)) > 0;

    public bool CountHints(string id) => Execute(
        "UPDATE attempts SET hints=(SELECT COUNT(*) FROM hints WHERE attempt_id=$id) WHERE id=$id AND status='active'", ("$id", id)) > 0;

    public AttemptRecord? FindAttempt(string id) => Query("SELECT *, EXISTS(SELECT 1 FROM writing_optional w WHERE w.attempt_id = attempts.id) FROM attempts WHERE id=$id", ReadAttempt, ("$id", id)).FirstOrDefault();

    /// <summary>Oldest first, which is the order proficiency is computed in.</summary>
    public List<AttemptRecord> Attempts() => Query("SELECT *, EXISTS(SELECT 1 FROM writing_optional w WHERE w.attempt_id = attempts.id) FROM attempts ORDER BY started_at", ReadAttempt);

    public void AddEvent(string attemptId, string action, string result, bool failed = false, DateTimeOffset? at = null) => Execute(
        "INSERT INTO events(attempt_id, at, action, result, failed) VALUES($a,$t,$n,$r,$f)",
        ("$a", attemptId), ("$t", Text(at ?? DateTimeOffset.UtcNow)), ("$n", action), ("$r", result), ("$f", failed));

    public AttemptEvent[] Events(string attemptId) => Query("SELECT at, action, result, failed FROM events WHERE attempt_id=$a ORDER BY seq",
        r => new AttemptEvent(Time(r.GetString(0)), r.GetString(1), r.GetString(2), r.GetBoolean(3)), ("$a", attemptId)).ToArray();

    /// <summary>Keeps a finished job. Only the newest two hundred are kept.</summary>
    public void SaveJob(Services.Job j)
    {
        Execute("INSERT OR REPLACE INTO jobs VALUES($id,$t,$d,$s,$a,$e,$x)", ("$id", j.Id), ("$t", j.Title), ("$d", j.Detail),
            ("$s", j.Step), ("$a", Text(j.StartedAt)), ("$e", Text(j.EndedAt!.Value)), ("$x", j.Error));
        Execute("DELETE FROM jobs WHERE id NOT IN (SELECT id FROM jobs ORDER BY ended_at DESC LIMIT 200)");
    }

    public List<Services.Job> Jobs(int count) => Query("SELECT * FROM jobs ORDER BY ended_at DESC LIMIT $n",
        r => new Services.Job(r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3), Time(r.GetString(4)), Time(r.GetString(5)), r.GetString(6)), ("$n", count));

    public void SaveHint(HintRecord hint) => Execute("INSERT OR IGNORE INTO hints VALUES($a,$l,$t)",
        ("$a", hint.AttemptId), ("$l", hint.Level), ("$t", Text(hint.RequestedAt)));

    public List<HintRecord> Hints(string attemptId) => Query("SELECT * FROM hints WHERE attempt_id=$a ORDER BY level",
        r => new HintRecord(r.GetString(0), r.GetInt32(1), Time(r.GetString(2))), ("$a", attemptId));

    public void SaveLab(LabRecord l)
    {
        Execute("INSERT INTO labs VALUES($id,$name,$vmx,$host,$port,$user,$key,$fp,$mid,$uuid,$at)",
            ("$id", l.Id), ("$name", l.Name), ("$vmx", l.VmxPath), ("$host", l.Host), ("$port", l.Port), ("$user", l.User),
            ("$key", l.KeyPath), ("$fp", l.Fingerprint), ("$mid", l.MachineId), ("$uuid", l.BiosUuid), ("$at", Text(l.RegisteredAt)));
        if (l.Os != OperatingSystems.Linux) Execute("INSERT OR REPLACE INTO lab_systems VALUES($id,$os)", ("$id", l.Id), ("$os", l.Os));
    }

    public void DeleteLab(string id) => Execute("DELETE FROM labs WHERE id=$id; DELETE FROM lab_systems WHERE lab_id=$id", ("$id", id));

    public List<LabRecord> Labs() => Query("SELECT labs.*, IFNULL(s.os, 'linux') FROM labs LEFT JOIN lab_systems s ON s.lab_id = labs.id ORDER BY registered_at", r => new LabRecord(
        r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetInt32(4), r.GetString(5), r.GetString(6),
        r.GetString(7), r.GetString(8), r.GetString(9), Time(r.GetString(10))) { Os = r.GetString(11) });

    public AiSettings AiSettings() => Query("SELECT value FROM settings WHERE key='ai'",
        r => JsonSerializer.Deserialize(r.GetString(0), AppJson.Default.AiSettings)!)
        .Select(s => s with { ApiKey = KeyVault.Open(s.ApiKey ?? ""), Saved = s.Saved?.Select(o => o with { ApiKey = KeyVault.Open(o.ApiKey ?? "") }).ToArray() })
        .FirstOrDefault() ?? new AiSettings();

    public void SaveAiSettings(AiSettings settings) => Execute(
        "INSERT INTO settings VALUES('ai',$v) ON CONFLICT(key) DO UPDATE SET value=$v",
        ("$v", JsonSerializer.Serialize(settings with
        {
            ApiKey = KeyVault.Seal(settings.ApiKey), Saved = settings.Saved?.Select(o => o with { ApiKey = KeyVault.Seal(o.ApiKey) }).ToArray(),
        }, AppJson.Default.AiSettings)));

    /// <summary>How the learner has set up the interface, as the web app wrote it.</summary>
    public string Preferences() => Query("SELECT value FROM settings WHERE key='preferences'", r => r.GetString(0)).FirstOrDefault() ?? "{}";

    /// <summary>The "system" preference: which operating system's content to show.</summary>
    public string ChosenSystem() => Preference("system") ?? OperatingSystems.Linux;

    /// <summary>Whether the learner chose, when starting, to leave the written parts out.</summary>
    public bool WritingOptional() => Preference("writing") == "optional";

    /// <summary>The faint preview of what Tab would fill in, on the simulated server. On unless turned off.</summary>
    public bool TerminalSuggestions()
    {
        using var saved = System.Text.Json.JsonDocument.Parse(Preferences());
        return !saved.RootElement.TryGetProperty("terminalSuggestions", out var value) || value.ValueKind != System.Text.Json.JsonValueKind.False;
    }

    /// <summary>A preference that is a number, or what it is when none was saved.</summary>
    public int PreferenceNumber(string name, int otherwise)
    {
        using var saved = System.Text.Json.JsonDocument.Parse(Preferences());
        return saved.RootElement.TryGetProperty(name, out var value) && value.ValueKind == System.Text.Json.JsonValueKind.Number
            && value.TryGetInt32(out var number) ? number : otherwise;
    }

    private string? Preference(string name)
    {
        using var saved = System.Text.Json.JsonDocument.Parse(Preferences());
        return saved.RootElement.TryGetProperty(name, out var value) && value.ValueKind == System.Text.Json.JsonValueKind.String
            ? value.GetString() : null;
    }

    public void SavePreferences(string json) => Execute(
        "INSERT INTO settings VALUES('preferences',$v) ON CONFLICT(key) DO UPDATE SET value=$v", ("$v", json));

    public VeyraLabs.Api.Services.UpdateState UpdateState() => Query("SELECT value FROM settings WHERE key='updates'",
        r => JsonSerializer.Deserialize(r.GetString(0), VeyraLabs.Api.Services.UpdateJson.Default.UpdateState)!).FirstOrDefault() ?? new();

    public void SaveUpdateState(VeyraLabs.Api.Services.UpdateState state) => Execute(
        "INSERT INTO settings VALUES('updates',$v) ON CONFLICT(key) DO UPDATE SET value=$v",
        ("$v", JsonSerializer.Serialize(state, VeyraLabs.Api.Services.UpdateJson.Default.UpdateState)));

    public VeyraLabs.Api.Labs.Vmware.VmIdleSettings VmIdle() => Query("SELECT value FROM settings WHERE key='vm-idle'",
        r => JsonSerializer.Deserialize(r.GetString(0), VeyraLabs.Api.Labs.Vmware.VmJson.Default.VmIdleSettings)!).FirstOrDefault() ?? new();

    public void SaveVmIdle(VeyraLabs.Api.Labs.Vmware.VmIdleSettings settings) => Execute(
        "INSERT INTO settings VALUES('vm-idle',$v) ON CONFLICT(key) DO UPDATE SET value=$v",
        ("$v", JsonSerializer.Serialize(settings, VeyraLabs.Api.Labs.Vmware.VmJson.Default.VmIdleSettings)));

    // For a list of attempts: each table read once, not once per row.
    public ILookup<string, HintRecord> AllHints() => Query("SELECT * FROM hints ORDER BY level",
        r => new HintRecord(r.GetString(0), r.GetInt32(1), Time(r.GetString(2)))).ToLookup(h => h.AttemptId);

    public ILookup<string, AttemptEvent> AllEvents() => Query("SELECT attempt_id, at, action, result, failed FROM events ORDER BY seq",
        r => (Id: r.GetString(0), Event: new AttemptEvent(Time(r.GetString(1)), r.GetString(2), r.GetString(3), r.GetBoolean(4))))
        .ToLookup(e => e.Id, e => e.Event);

    public ILookup<string, TutorMessage> AllTutorMessages() => Query("SELECT attempt_id, role, content, at FROM tutor_messages ORDER BY seq",
        r => (Id: r.GetString(0), Message: new TutorMessage(r.GetString(1), r.GetString(2), Time(r.GetString(3)))))
        .ToLookup(m => m.Id, m => m.Message);

    public Dictionary<string, Review?> AllReviews() => Query("SELECT attempt_id, json FROM reviews",
        r => (Id: r.GetString(0), Review: JsonSerializer.Deserialize(r.GetString(1), AppJson.Default.Review))).ToDictionary(r => r.Id, r => r.Review);

    public HashSet<string> SimIds() => [.. Query("SELECT attempt_id FROM sim_states", r => r.GetString(0))];

    public Review? FindReview(string attemptId) => Query("SELECT json FROM reviews WHERE attempt_id=$a",
        r => JsonSerializer.Deserialize(r.GetString(0), AppJson.Default.Review), ("$a", attemptId)).FirstOrDefault();

    public void SaveReview(string attemptId, Review review) => Execute(
        "INSERT INTO reviews VALUES($a,$j) ON CONFLICT(attempt_id) DO UPDATE SET json=$j",
        ("$a", attemptId), ("$j", JsonSerializer.Serialize(review, AppJson.Default.Review)));

    public TutorMessage[] TutorMessages(string attemptId) => Query(
        "SELECT role, content, at FROM tutor_messages WHERE attempt_id=$a ORDER BY seq",
        r => new TutorMessage(r.GetString(0), r.GetString(1), Time(r.GetString(2))), ("$a", attemptId)).ToArray();

    public void AddTutorMessage(string attemptId, TutorMessage message) => Execute(
        "INSERT INTO tutor_messages(attempt_id, role, content, at) VALUES($a,$r,$c,$t)",
        ("$a", attemptId), ("$r", message.Role), ("$c", message.Content), ("$t", Text(message.At)));

    public void SaveSim(string attemptId, SimState state) => Execute(
        "INSERT INTO sim_states VALUES($a,$j) ON CONFLICT(attempt_id) DO UPDATE SET json=$j",
        ("$a", attemptId), ("$j", JsonSerializer.Serialize(state, AppJson.Default.SimState)));

    public SimState? FindSim(string attemptId) => Query("SELECT json FROM sim_states WHERE attempt_id=$a",
        r => JsonSerializer.Deserialize(r.GetString(0), AppJson.Default.SimState), ("$a", attemptId)).FirstOrDefault();

    /// <summary>The night office's consequences. On unless turned off.</summary>
    public bool Consequences() => Preference("consequences") != "off";

    public RackState? FindRack(string server) => Query("SELECT json FROM night_racks WHERE server=$s",
        r => JsonSerializer.Deserialize(r.GetString(0), AppJson.Default.RackState), ("$s", server)).FirstOrDefault();

    public void SaveRack(string server, RackState state) => Execute(
        "INSERT INTO night_racks VALUES($s,$j) ON CONFLICT(server) DO UPDATE SET json=$j",
        ("$s", server), ("$j", JsonSerializer.Serialize(state, AppJson.Default.RackState)));

    public void DeleteRack(string server) => Execute("DELETE FROM night_racks WHERE server=$s", ("$s", server));

    public void DeleteSim(string attemptId) => Execute("DELETE FROM sim_states WHERE attempt_id=$a", ("$a", attemptId));

    public List<ChatSession> ChatSessions() => Query("SELECT id, title, updated_at FROM chat_sessions ORDER BY updated_at DESC",
        r => new ChatSession(r.GetString(0), r.GetString(1), Time(r.GetString(2))));

    public ChatSession? FindChatSession(string id) => ChatSessions().FirstOrDefault(s => s.Id == id);

    public void SaveChatSession(ChatSession s) => Execute(
        "INSERT INTO chat_sessions VALUES($id,$t,$u) ON CONFLICT(id) DO UPDATE SET title=$t, updated_at=$u",
        ("$id", s.Id), ("$t", s.Title), ("$u", Text(s.UpdatedAt)));

    /// <summary>Forgets the conversation. Exercises made in it stay.</summary>
    public void DeleteChatSession(string id) => Execute(
        "DELETE FROM chat_messages WHERE session_id=$id; DELETE FROM chat_sessions WHERE id=$id", ("$id", id));

    public List<StoredMessage> ChatMessages(string sessionId) => Query(
        "SELECT seq, role, content, image, draft_json, at FROM chat_messages WHERE session_id=$s ORDER BY seq",
        r => new StoredMessage(r.GetInt64(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetString(4), Time(r.GetString(5))),
        ("$s", sessionId));

    public void AddChatMessage(string sessionId, StoredMessage m) => Execute(
        "INSERT INTO chat_messages(session_id, role, content, image, draft_json, at) VALUES($s,$r,$c,$i,$d,$t)",
        ("$s", sessionId), ("$r", m.Role), ("$c", m.Content), ("$i", m.Image), ("$d", m.DraftJson), ("$t", Text(m.At)));

    public void SaveDraft(long seq, string draftJson) => Execute("UPDATE chat_messages SET draft_json=$d WHERE seq=$s", ("$d", draftJson), ("$s", seq));

    public void DeleteChatSessions() => Execute("DELETE FROM chat_messages; DELETE FROM chat_sessions");

    /// <summary>Oldest first.</summary>
    public List<QuestionAnswer> QuestionAnswers() => Query(
        "SELECT question_id, skill, difficulty, correct, at, prompt, chosen, answer, source, hinted FROM question_answers ORDER BY seq",
        r => new QuestionAnswer(QuestionBank.Current(r.GetString(0)), r.GetString(1), r.GetInt32(2), r.GetBoolean(3), Time(r.GetString(4)),
            r.GetString(5), r.GetString(6), r.GetString(7), r.GetString(8), r.GetBoolean(9)));

    public void AddQuestionAnswer(QuestionAnswer a) => Execute(
        "INSERT INTO question_answers(question_id, skill, difficulty, correct, at, prompt, chosen, answer, source, hinted) VALUES($q,$s,$d,$c,$t,$p,$h,$a,$o,$i)",
        ("$q", a.QuestionId), ("$s", a.Skill), ("$d", a.Difficulty), ("$c", a.Correct), ("$t", Text(a.At)), ("$p", a.Prompt),
        ("$h", a.Chosen), ("$a", a.Answer), ("$o", a.Source), ("$i", a.Hinted));

    /// <summary>Every go at a lesson's check, oldest first.</summary>
    public List<LessonRun> LessonRuns() => Query("SELECT lesson_id, correct, total, at FROM lesson_runs ORDER BY seq",
        r => new LessonRun(r.GetString(0), r.GetInt32(1), r.GetInt32(2), Time(r.GetString(3))));

    public void AddLessonRun(LessonRun run) => Execute("INSERT INTO lesson_runs(lesson_id, correct, total, at) VALUES($l,$r,$n,$t)",
        ("$l", run.LessonId), ("$r", run.Right), ("$n", run.Total), ("$t", Text(run.At)));

    public SkillSummary? SkillSummary() => Query("SELECT value FROM settings WHERE key='skill-summary'",
        r => JsonSerializer.Deserialize(r.GetString(0), SummaryJson.Default.SkillSummary)).FirstOrDefault();

    public void SaveSkillSummary(SkillSummary summary) => Execute(
        "INSERT INTO settings VALUES('skill-summary',$v) ON CONFLICT(key) DO UPDATE SET value=$v",
        ("$v", JsonSerializer.Serialize(summary, SummaryJson.Default.SkillSummary)));

    /// <summary>
    /// Whether the loaded model may add questions by itself, off until the learner switches it on, and how often.
    /// Kept as "on 60"; "on" alone, from before there was a choice, means the default.
    /// </summary>
    public WritingSetting QuestionWriting()
    {
        var parts = (Query("SELECT value FROM settings WHERE key='question-writing'", r => r.GetString(0)).FirstOrDefault() ?? "off").Split(' ');
        return new(parts[0] == "on", parts.Length > 1 && int.TryParse(parts[1], out var minutes) ? minutes : WritingSetting.Default);
    }

    public void SaveQuestionWriting(WritingSetting setting) => Execute(
        "INSERT INTO settings VALUES('question-writing',$v) ON CONFLICT(key) DO UPDATE SET value=$v",
        ("$v", $"{(setting.Automatic ? "on" : "off")} {setting.Minutes}"));

    /// <summary>The set in which each question was last shown, counting up from 1.</summary>
    public Dictionary<string, long> ShownQuestions() =>
        Query("SELECT question_id, turn FROM shown_questions", r => (Id: r.GetString(0), Turn: r.GetInt64(1))).ToDictionary(x => x.Id, x => x.Turn);

    public void MarkShown(IEnumerable<string> ids, long turn)
    {
        foreach (var id in ids)
            Execute("INSERT INTO shown_questions VALUES($q,$t) ON CONFLICT(question_id) DO UPDATE SET turn=$t", ("$q", id), ("$t", turn));
    }

    /// <summary>Questions the learner's model wrote, so they can be asked again after a restart.</summary>
    public List<Question> ModelQuestions() => Query("SELECT json FROM model_questions ORDER BY seq",
        r => JsonSerializer.Deserialize(r.GetString(0), QuestionJson.Default.Question)!);

    public void SaveModelQuestion(Question question, int keep)
    {
        Execute("INSERT INTO model_questions(json) VALUES($j)", ("$j", JsonSerializer.Serialize(question, QuestionJson.Default.Question)));
        Execute("DELETE FROM model_questions WHERE seq NOT IN (SELECT seq FROM model_questions ORDER BY seq DESC LIMIT $n)", ("$n", keep));
    }

    /// <summary>Deleted problems that ship with the app. Made ones carry their own flag.</summary>
    public List<string> RemovedExercises() => Query("SELECT id FROM removed_exercises", r => r.GetString(0));

    public void SetRemovedExercise(string id, bool removed) => Execute(
        removed ? "INSERT OR IGNORE INTO removed_exercises VALUES($id)" : "DELETE FROM removed_exercises WHERE id=$id", ("$id", id));

    public List<(string Json, bool Hidden)> CustomExercises() => Query("SELECT json, hidden FROM custom_exercises",
        r => (r.GetString(0), r.GetBoolean(1)));

    public void SaveCustomExercise(string id, string json) => Execute(
        "INSERT INTO custom_exercises VALUES($id,$j,0) ON CONFLICT(id) DO UPDATE SET json=$j, hidden=0", ("$id", id), ("$j", json));

    public void HideCustomExercise(string id, bool hidden) => Execute("UPDATE custom_exercises SET hidden=$h WHERE id=$id", ("$h", hidden), ("$id", id));

    // For sizing and deleting data a part at a time. Table and column names are only ever the app's own constants.

    public bool HasTable(string table) =>
        Query("SELECT 1 FROM sqlite_master WHERE type='table' AND name=$n", _ => true, ("$n", table)).Count > 0;

    public List<string> Keys(string table, string column) => Query($"SELECT {column} FROM {table}", r => r.GetString(0));

    /// <summary>How many rows there are and roughly what they take, optionally only those whose column is in the set.</summary>
    public (int Rows, long Bytes) Measure(string table, string? column = null, IReadOnlySet<string>? keys = null)
    {
        if (!HasTable(table)) return default;
        var sizes = Query($"SELECT * FROM {table}", r =>
        {
            if (column is not null && !keys!.Contains(r.GetString(r.GetOrdinal(column)))) return -1L;
            long size = 0;
            for (var i = 0; i < r.FieldCount; i++)
                if (!r.IsDBNull(i)) size += System.Text.Encoding.UTF8.GetByteCount(Convert.ToString(r.GetValue(i), CultureInfo.InvariantCulture)!);
            return size;
        }).Where(size => size >= 0).ToArray();
        return (sizes.Length, sizes.Sum());
    }

    /// <summary>Deletes every row, or only those whose column is one of the keys.</summary>
    public void DeleteRows(string table, string? column = null, IEnumerable<string>? keys = null)
    {
        if (!HasTable(table)) return;
        if (column is null) Execute($"DELETE FROM {table}");
        else foreach (var key in keys!) Execute($"DELETE FROM {table} WHERE {column}=$k", ("$k", key));
    }

    /// <summary>Gives the space of deleted rows back.</summary>
    public void Compact()
    {
        Execute("VACUUM");
        Execute("PRAGMA wal_checkpoint(TRUNCATE)");
    }

    private static AttemptRecord ReadAttempt(SqliteDataReader r) => new()
    {
        Id = r.GetString(0), ExerciseId = r.GetString(1), ExerciseVersion = r.GetInt32(2), Seed = r.GetInt32(3),
        LabId = r.IsDBNull(4) ? null : r.GetString(4), Status = r.GetString(5), StartedAt = Time(r.GetString(6)),
        EndedAt = r.IsDBNull(7) ? null : Time(r.GetString(7)), Hypothesis = r.GetString(8), Explanation = r.GetString(9),
        Hints = r.GetInt32(10), Score = r.IsDBNull(11) ? null : r.GetInt32(11), Resolved = r.GetBoolean(12),
        Xp = r.GetInt32(13), ResultJson = r.GetString(14), NeedsRestore = r.GetBoolean(15),
        Failure = r.GetString(16), SaveName = r.GetString(17), SavedAt = r.IsDBNull(18) ? null : Time(r.GetString(18)), SavedRunning = r.GetBoolean(19),
        Box = r.GetString(20), WritingOptional = r.GetBoolean(21),
    };

    private static string Text(DateTimeOffset time) => time.UtcDateTime.ToString("O", CultureInfo.InvariantCulture);
    private static DateTimeOffset Time(string text) => DateTimeOffset.Parse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind);

    private SqliteCommand Command(SqliteConnection db, string sql, (string Name, object? Value)[] args)
    {
        var command = db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in args) command.Parameters.AddWithValue(name, value ?? DBNull.Value);
        return command;
    }

    private SqliteConnection Open()
    {
        var db = new SqliteConnection(_connection);
        db.Open();
        if (FlushEveryWrite) return db;
        using var pragma = db.CreateCommand();
        pragma.CommandText = "PRAGMA synchronous=OFF";
        pragma.ExecuteNonQuery();
        return db;
    }

    // The connection that everything inside <see cref="Atomically"/> shares.
    private readonly AsyncLocal<SqliteConnection?> _shared = new();

    /// <summary>Everything written by <paramref name="work"/> is kept together, or not at all.</summary>
    public T Atomically<T>(Func<T> work)
    {
        using var db = Open();
        Execute(db, "BEGIN IMMEDIATE");
        _shared.Value = db;
        try
        {
            var result = work();
            Execute(db, "COMMIT");
            return result;
        }
        // Closing the connection without a commit undoes it all.
        finally { _shared.Value = null; }
    }

    private void Execute(SqliteConnection db, string sql)
    {
        using var command = Command(db, sql, []);
        command.ExecuteNonQuery();
    }

    private int Execute(string sql, params (string, object?)[] args)
    {
        using var own = _shared.Value is null ? Open() : null;
        var db = own ?? _shared.Value!;
        using var command = Command(db, sql, args);
        return command.ExecuteNonQuery();
    }

    private List<T> Query<T>(string sql, Func<SqliteDataReader, T> read, params (string, object?)[] args)
    {
        using var own = _shared.Value is null ? Open() : null;
        var db = own ?? _shared.Value!;
        using var command = Command(db, sql, args);
        using var reader = command.ExecuteReader();
        var rows = new List<T>();
        while (reader.Read()) rows.Add(read(reader));
        return rows;
    }
}
