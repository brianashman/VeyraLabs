using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Api.Services;


public sealed record SkillState(string Skill, double Proficiency, int Attempts, int Resolved, int Hints, DateTimeOffset? LastPracticed,
    int Questions = 0, int QuestionsRight = 0, int Solved = 0, int Work = 0, int Known = 0, int Bank = 0, double Ceiling = 0,
    int Read = 0, int Lessons = 0);
/// <summary>How much there is to do in all.</summary>
public sealed record ContentTotals(int Problems, int Projects, int Investigations, int Questions, int Points, int Lessons);
public sealed record SkillChange(string Skill, double Before, double After);
public sealed record Achievement(string Id, string Title, string Description, bool Earned);
public sealed record Recommendation(string ExerciseId, string Title, string Reason);
public sealed record Dashboard(int Xp, int Level, int XpIntoLevel, int XpForLevel, int Resolved, int Completed, int StreakDays,
    int MinutesPracticed, SkillState[] Skills, Achievement[] Achievements, Recommendation? Next, ContentTotals Totals, double Overall, NextStep? Path = null)
{
    /// <summary>Days with anything practiced, however far apart.</summary>
    public int DaysPracticed { get; init; }
    public TimeChoices? Time { get; init; }
}

/// <summary>Every number the learner sees comes from these rules, so it can be explained and tested.</summary>
public static partial class Scoring
{
    public const int FullShift = 4;

    /// <summary>
    /// What share of a shift's points and XP a shift of this size is worth. The attempt's version is 100 plus its number
    /// of companies; shifts from before they could be sized have version 1 and count in full.
    /// </summary>
    public static double ShiftShare(int version) => version < 100 ? 1 : Math.Min(1.0, (version - 100) / (double)FullShift);

    /// <summary>
    /// Every score is out of everything there is to do in the app, so 100 is all of it. A skill holds what you have done
    /// that practises it, and can only climb as far as its share of the content (its ceiling). Problems,
    /// projects and investigations are worth <see cref="PointsPerLevel"/> points per difficulty level, a lesson
    /// <see cref="LessonPoints"/> and a question one point. Deleted items, and questions a model or your own work produced that have no hand-written original, are
    /// left out of both sides.
    /// </summary>
    public static SkillState[] Skills(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library, IEnumerable<QuestionAnswer>? answers = null,
        IEnumerable<LessonRun>? lessons = null) => Replay(attempts, library, answers, lessons).Skills;

    public const int PointsPerLevel = 5;
    /// <summary>For passing a lesson's check first time. Passing it on a later go is worth half.</summary>
    public const int LessonPoints = 2;

    private sealed record Item(string[] Skills, int Points);

    /// <summary>Everything of one system that counts toward a skill, keyed by exercise id or bank question id.</summary>
    private static Dictionary<string, Item> Content(ExerciseLibrary library, string os)
    {
        var items = new Dictionary<string, Item>();
        foreach (var e in library.Offering.Where(e => e.Os == os)) items[e.Id] = new(e.Skills, e.Difficulty * PointsPerLevel);
        foreach (var k in InvestigationKind.All.Append(InvestigationKind.Shift)) items[k.ExerciseId] = new(k.Skills, k.Difficulty * PointsPerLevel);
        foreach (var q in QuestionBank.All.Where(q => q.Os == os)) items[q.Id] = new([q.Skill], 1);
        foreach (var l in LessonLibrary.For(os)) items["lesson." + l.Id] = new([l.Skill], LessonPoints);
        foreach (var j in PlaceJobs.All.Where(j => j.Os is null || j.Os == os))
            items[PlaceJobs.Prefix + j.Id] = new(j.Skills, j.Difficulty * PointsPerLevel);
        if (os == OperatingSystems.Linux)
            foreach (var d in Drills.Drills.All) items["drill." + d.Id] = new(["networking"], 1);
        return items;
    }

    public static ContentTotals Totals(ExerciseLibrary library)
    {
        var os = library.Os; // read once: it comes from the database
        return new(library.All.Count, library.Projects.Count, InvestigationKind.All.Length, QuestionBank.All.Count(q => q.Os == os),
            Content(library, os).Values.Sum(i => i.Points), LessonLibrary.For(os).Length);
    }

    /// <summary>Points as a score out of 100, to one decimal and rounded down, so 100 is only ever everything.</summary>
    private static double OutOf(double points, int total) => Math.Floor(1000 * points / total + 1e-9) / 10;

    /// <summary>The score across all skills, each item counted once.</summary>
    public static double Overall(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library, IEnumerable<QuestionAnswer>? answers = null,
        IEnumerable<LessonRun>? lessons = null) => Replay(attempts, library, answers, lessons).Overall;

    // A model's rewording of a bank question keeps its skill and answer, so it earns what the original would, once.
    private static readonly Dictionary<(string, string), string> Originals = ByAnswer();

    // Today's wording first, then the earlier ones that saved answers may still carry.
    private static Dictionary<(string, string), string> ByAnswer()
    {
        var skills = QuestionBank.All.DistinctBy(q => q.Id).ToDictionary(q => q.Id, q => q.Skill);
        return QuestionBank.All.Select(q => (q.Skill, q.Answer, q.Id))
            .Concat(FormerAnswers.All.Where(f => skills.ContainsKey(f.Id)).Select(f => (Skill: skills[f.Id], f.Answer, f.Id)))
            .DistinctBy(q => (q.Skill, q.Answer)).ToDictionary(q => (q.Skill, q.Answer), q => q.Id);
    }

    /// <summary>
    /// What each submitted attempt did to the skill estimates, keyed by attempt id. A problem only counts among its own
    /// system's content, so name that system for a problem of another one than is chosen.
    /// </summary>
    public static Dictionary<string, SkillChange[]> SkillChanges(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library,
        IEnumerable<QuestionAnswer>? answers = null, IEnumerable<LessonRun>? lessons = null, string? os = null) => Replay(attempts, library, answers, lessons, os).Changes;

    private static (SkillState[] Skills, Dictionary<string, SkillChange[]> Changes, double Overall) Replay(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library,
        IEnumerable<QuestionAnswer>? answers, IEnumerable<LessonRun>? lessons, string? os = null)
    {
        var content = Content(library, os ?? library.Os);
        var everything = content.Values.Sum(i => i.Points);
        var earned = new Dictionary<string, double>(); // by item, so nothing counts twice
        var changes = new Dictionary<string, SkillChange[]>();
        var values = new Dictionary<string, (int Attempts, int Resolved, int Hints, DateTimeOffset? Last)>();
        // Each skill's points are kept as a running total: adding them up for every attempt grew with the history twice over.
        var points = new Dictionary<string, double>();
        double Score(string skill) => OutOf(points.GetValueOrDefault(skill), everything);
        void Count(string id, double change)
        {
            foreach (var skill in content[id].Skills.Distinct()) points[skill] = points.GetValueOrDefault(skill) + change;
        }
        void Earn(string id, double value)
        {
            Count(id, value - earned.GetValueOrDefault(id));
            earned[id] = value;
        }
        void Lose(string id)
        {
            if (earned.Remove(id, out var had)) Count(id, -had);
        }

        // Questions and problems are replayed in the order they happened.
        var asked = new Queue<QuestionAnswer>((answers ?? []).OrderBy(a => a.At));
        var tally = new Dictionary<string, (int Asked, int Right)>();
        var checks = new Queue<LessonRun>((lessons ?? []).OrderBy(r => r.At));
        var tried = new HashSet<string>();
        void Checked(DateTimeOffset until)
        {
            while (checks.TryPeek(out var run) && run.At <= until)
            {
                checks.Dequeue();
                // A solved place job is kept with the lesson results.
                var job = run.LessonId.StartsWith(PlaceJobs.Prefix, StringComparison.Ordinal);
                var id = job ? PlaceJobs.Counts(run.LessonId[PlaceJobs.Prefix.Length..]) : "lesson." + run.LessonId;
                if (id is null || !content.TryGetValue(id, out var lesson)) continue;
                // Only the first go can earn everything, as the check shows its answers afterwards.
                var first = tried.Add(id);
                if (run.Passed) Earn(id, Math.Max(earned.GetValueOrDefault(id), first ? lesson.Points : lesson.Points / 2.0));
                foreach (var skill in lesson.Skills)
                {
                    var v = values.GetValueOrDefault(skill);
                    v.Last = v.Last > run.At ? v.Last : run.At;
                    if (job) (v.Attempts, v.Resolved) = (v.Attempts + 1, v.Resolved + 1);
                    values[skill] = v;
                }
            }
        }
        void Answered(DateTimeOffset until)
        {
            while (asked.TryPeek(out var answer) && answer.At <= until)
            {
                asked.Dequeue();
                // Another system's question is in the history but not in the score of the one being shown.
                if (answer.Source == "drill")
                {
                    var parts = answer.QuestionId.Split('.');
                    var drillId = parts.Length >= 2 ? parts[0] + "." + parts[1] : "";
                    if (content.ContainsKey(drillId))
                    {
                        if (!answer.Correct) Lose(drillId);
                        else Earn(drillId, Math.Max(earned.GetValueOrDefault(drillId), answer.Hinted ? 0.5 : 1));
                    }
                }
                // A question that counts in its own right earns under its own id, even if another has the same answer.
                else if ((content.ContainsKey(answer.QuestionId) ? answer.QuestionId : Originals.GetValueOrDefault((answer.Skill, answer.Answer))) is { } id
                    && content.ContainsKey(id))
                {
                    // The latest answer counts: getting it wrong takes the point back. With a hint it is worth half.
                    if (!answer.Correct) Lose(id);
                    else Earn(id, Math.Max(earned.GetValueOrDefault(id), answer.Hinted ? 0.5 : 1));
                }
                var v = values.GetValueOrDefault(answer.Skill);
                v.Last = v.Last > answer.At ? v.Last : answer.At;
                values[answer.Skill] = v;
                var t = tally.GetValueOrDefault(answer.Skill);
                tally[answer.Skill] = (t.Asked + 1, t.Right + (answer.Correct ? 1 : 0));
            }
        }
        foreach (var attempt in attempts.Where(a => a.Status == "completed").OrderBy(a => a.EndedAt))
        {
            Answered(attempt.EndedAt ?? DateTimeOffset.MinValue);
            Checked(attempt.EndedAt ?? DateTimeOffset.MinValue);
            // Server problems and investigations feed the same skills.
            var skills = InvestigationKind.Find(attempt.ExerciseId)?.Skills ?? library.Find(attempt.ExerciseId)?.Skills ?? [];
            var before = skills.Select(Score).ToArray();
            if (content.TryGetValue(attempt.ExerciseId, out var item))
            {
                var had = earned.GetValueOrDefault(attempt.ExerciseId);
                // The best score stands; failing it later halves what it is worth until it is solved again.
                var share = attempt.ExerciseId == InvestigationKind.Shift.ExerciseId ? ShiftShare(attempt.ExerciseVersion) : 1;
                if (attempt.Resolved) Earn(attempt.ExerciseId, Math.Max(had, item.Points * share * (attempt.Score ?? 0) / 100.0));
                else if (had > 0) Earn(attempt.ExerciseId, had / 2);
            }
            var changed = new List<SkillChange>();
            foreach (var (skill, was) in skills.Zip(before))
            {
                var v = values.GetValueOrDefault(skill);
                changed.Add(new(skill, was, Score(skill)));
                values[skill] = (v.Attempts + 1, v.Resolved + (attempt.Resolved ? 1 : 0), v.Hints + attempt.Hints, attempt.EndedAt);
            }
            changes[attempt.Id] = [.. changed];
        }
        Answered(DateTimeOffset.MaxValue);
        Checked(DateTimeOffset.MaxValue);

        return (values.Where(v => content.Values.Any(i => i.Skills.Contains(v.Key))).Select(v =>
            {
                var mine = content.Where(i => i.Value.Skills.Contains(v.Key)).Select(i => i.Key).ToArray();
                bool IsQuestion(string id) => id.StartsWith("bank.", StringComparison.Ordinal) || id.StartsWith("drill.", StringComparison.Ordinal);
                var questions = mine.Count(IsQuestion);
                var known = mine.Count(id => IsQuestion(id) && earned.ContainsKey(id));
                var read = mine.Count(id => id.StartsWith("lesson.", StringComparison.Ordinal));
                var passed = mine.Count(id => id.StartsWith("lesson.", StringComparison.Ordinal) && earned.ContainsKey(id));
                var solved = mine.Count(earned.ContainsKey) - known - passed;
                return new SkillState(v.Key, Score(v.Key), v.Value.Attempts, v.Value.Resolved, v.Value.Hints, v.Value.Last,
                    tally.GetValueOrDefault(v.Key).Asked, tally.GetValueOrDefault(v.Key).Right,
                    solved, mine.Length - questions - read, known, questions, OutOf(mine.Sum(id => content[id].Points), everything),
                    passed, read);
            })
            .OrderByDescending(s => s.Proficiency).ThenBy(s => s.Skill).ToArray(), changes, OutOf(earned.Values.Sum(), everything));
    }

    public static Dashboard Dashboard(List<AttemptRecord> attempts, ExerciseLibrary library, DateTimeOffset now,
        IEnumerable<QuestionAnswer>? answers = null, IEnumerable<LessonRun>? lessons = null, int due = 0)
    {
        var completed = attempts.Where(a => a.Status == "completed").ToList();
        var resolved = completed.Where(a => a.Resolved).ToList();
        var xp = completed.Sum(a => a.Xp);
        // Level n starts at 100 * (n-1)^2 XP.
        var level = (int)Math.Sqrt(xp / 100.0) + 1;
        var floor = 100 * (level - 1) * (level - 1);

        var days = completed.Select(a => a.EndedAt!.Value.ToLocalTime().Date).ToHashSet();
        var day = now.ToLocalTime().Date;
        if (!days.Contains(day)) day = day.AddDays(-1);
        var streak = 0;
        while (days.Contains(day)) { streak++; day = day.AddDays(-1); }

        // Time on an attempt is capped so an exercise left open overnight does not count as study.
        var minutes = (int)attempts.Where(a => a.EndedAt is not null && a.Status != "failed").Sum(a => Math.Min(120, (a.EndedAt!.Value - a.StartedAt).TotalMinutes));

        var solvedIds = resolved.Select(a => a.ExerciseId).ToHashSet();
        bool IsProject(AttemptRecord a) => library.Find(a.ExerciseId)?.Project == true;
        Achievement[] achievements =
        [
            new("first-fix", "First fix", "Resolve your first problem.", resolved.Count > 0),
            new("independent", "On your own", "Resolve a problem without any hints.", resolved.Any(a => a.Hints == 0)),
            new("clean", "Clean hands", "Score 100: fixed, nothing else broken, no hints.", resolved.Any(a => a.Score == 100)),
            new("comeback", "Comeback", "Resolve a problem you failed earlier.",
                resolved.Any(r => completed.Any(f => !f.Resolved && f.ExerciseId == r.ExerciseId && f.EndedAt < r.EndedAt))),
            new("builder", "Builder", "Complete a project.", resolved.Any(IsProject)),
            new("breadth", "Breadth", "Resolve two different problems.", solvedIds.Count >= 2),
        ];

        var failed = completed.LastOrDefault(a => !a.Resolved && !solvedIds.Contains(a.ExerciseId));
        Recommendation? next = null;
        if (failed is not null && library.Offered(failed.ExerciseId) is { Project: false } retry)
            next = new(retry.Id, retry.Title, "You have not resolved this one yet. A new attempt gets different details.");
        else if (library.All.FirstOrDefault(e => !solvedIds.Contains(e.Id)) is { } fresh)
            next = new(fresh.Id, fresh.Title, solvedIds.Count == 0 ? "A good place to start." : "You have not tried to solve this one yet.");
        else if (resolved.OrderBy(a => a.EndedAt).FirstOrDefault(a => library.Offered(a.ExerciseId) is { Project: false }) is { } oldest && library.Offered(oldest.ExerciseId) is { } review)
            next = new(review.Id, review.Title, "Everything is solved. This is the one you practiced longest ago.");

        var replay = Replay(attempts, library, answers, lessons);
        return new Dashboard(xp, level, xp - floor, 100 * level * level - floor, solvedIds.Count, completed.Count, streak, minutes,
            replay.Skills, achievements, next, Totals(library),
            replay.Overall, LearningPath.Next(attempts, library, lessons ?? []))
        {
            DaysPracticed = days.Concat((answers ?? []).Select(a => a.At.ToLocalTime().Date))
                .Concat((lessons ?? []).Select(l => l.At.ToLocalTime().Date)).Distinct().Count(),
            Time = LearningPath.ForTime(attempts, library, lessons ?? [], due),
        };
    }
}
