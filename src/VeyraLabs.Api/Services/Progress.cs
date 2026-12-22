using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Api.Services;

public sealed record CheckOutcome(string Id, string Label, bool Passed, bool Collateral);
public sealed record ScoreLine(string Label, int Points);
public sealed record ScoreCard(bool Resolved, int Score, int Xp, CheckOutcome[] Checks, ScoreLine[] Breakdown);

public sealed record SkillState(string Skill, int Proficiency, int Attempts, int Resolved, int Hints, DateTimeOffset? LastPracticed,
    int Questions = 0, int QuestionsRight = 0);
public sealed record SkillChange(string Skill, int Before, int After);
public sealed record Achievement(string Id, string Title, string Description, bool Earned);
public sealed record Recommendation(string ExerciseId, string Title, string Reason);
public sealed record Dashboard(int Xp, int Level, int XpIntoLevel, int XpForLevel, int Resolved, int Completed, int StreakDays,
    int MinutesPracticed, SkillState[] Skills, Achievement[] Achievements, Recommendation? Next);

/// <summary>Every number the learner sees comes from these rules, so it can be explained and tested.</summary>
public static class Scoring
{
    public const int HintPenalty = 10;
    public const int CollateralPenalty = 15;
    public const int UnresolvedCap = 40;

    public static ScoreCard Score(int difficulty, CheckOutcome[] checks, int hints, bool solvedBefore, bool project = false)
    {
        var required = checks.Where(c => !c.Collateral).ToArray();
        var passed = required.Count(c => c.Passed);
        var broken = checks.Count(c => c.Collateral && !c.Passed);
        var resolved = passed == required.Length;

        var breakdown = new List<ScoreLine> { new($"Success conditions met: {passed} of {required.Length}", (int)Math.Round(100.0 * passed / required.Length)) };
        if (broken > 0) breakdown.Add(new($"New problems introduced: {broken}", -CollateralPenalty * broken));
        if (hints > 0) breakdown.Add(new($"Hints used: {hints}", -HintPenalty * hints));
        var score = Math.Clamp(breakdown.Sum(b => b.Points), 0, 100);
        if (!resolved && score > UnresolvedCap)
        {
            breakdown.Add(new($"{(project ? "Requirements not all met" : "Problem not resolved")}: capped at {UnresolvedCap}", UnresolvedCap - score));
            score = UnresolvedCap;
        }

        var xp = 0;
        if (resolved)
        {
            xp = difficulty * score / 2;
            if (hints == 0 && broken == 0) xp += difficulty * 25;
            if (solvedBefore) xp /= 4; // replays teach less, so they pay less
        }
        return new ScoreCard(resolved, score, xp, checks, [.. breakdown]);
    }

    /// <summary>
    /// Proficiency moves toward a ceiling set by difficulty (25 per level), so easy wins never read as mastery.
    /// An unresolved attempt takes away 15 percent; a repeat of a solved exercise counts for little.
    /// </summary>
    public static SkillState[] Skills(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library, IEnumerable<QuestionAnswer>? answers = null) =>
        Replay(attempts, library, answers).Skills;

    /// <summary>Questions alone never read as more than "Capable": that takes fixing things.</summary>
    public const int QuestionCeiling = 50;

    /// <summary>What each submitted attempt did to the skill estimates, keyed by attempt id.</summary>
    public static Dictionary<string, SkillChange[]> SkillChanges(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library,
        IEnumerable<QuestionAnswer>? answers = null) => Replay(attempts, library, answers).Changes;

    private static (SkillState[] Skills, Dictionary<string, SkillChange[]> Changes) Replay(IEnumerable<AttemptRecord> attempts, ExerciseLibrary library,
        IEnumerable<QuestionAnswer>? answers)
    {
        var changes = new Dictionary<string, SkillChange[]>();
        var values = new Dictionary<string, (double P, int Attempts, int Resolved, int Hints, DateTimeOffset? Last)>();
        var solved = new HashSet<string>();
        // Questions and problems move the same estimates, in the order they happened.
        var asked = new Queue<QuestionAnswer>((answers ?? []).OrderBy(a => a.At));
        var tally = new Dictionary<string, (int Asked, int Right)>();
        var known = new HashSet<string>();
        void Answered(DateTimeOffset until)
        {
            while (asked.TryPeek(out var answer) && answer.At <= until)
            {
                asked.Dequeue();
                var v = values.GetValueOrDefault(answer.Skill);
                if (!answer.Correct) v.P *= 0.97;
                // Only the first right answer to a question teaches anything.
                else if (known.Add(answer.QuestionId))
                {
                    var target = Math.Min(answer.Difficulty * 25, QuestionCeiling);
                    // With a hint it counts for half.
                    if (target > v.P) v.P += (answer.Hinted ? 0.05 : 0.1) * (target - v.P);
                }
                v.Last = v.Last > answer.At ? v.Last : answer.At;
                values[answer.Skill] = v;
                var t = tally.GetValueOrDefault(answer.Skill);
                tally[answer.Skill] = (t.Asked + 1, t.Right + (answer.Correct ? 1 : 0));
            }
        }
        foreach (var attempt in attempts.Where(a => a.Status == "completed").OrderBy(a => a.EndedAt))
        {
            Answered(attempt.EndedAt ?? DateTimeOffset.MinValue);
            // Server problems and investigations feed the same skills.
            var (skills, difficulty) = InvestigationKind.Find(attempt.ExerciseId) is { } kind ? (kind.Skills, kind.Difficulty)
                : library.Find(attempt.ExerciseId) is { } exercise ? (exercise.Skills, exercise.Difficulty) : ([], 0);
            var repeat = solved.Contains(attempt.ExerciseId);
            var changed = new List<SkillChange>();
            foreach (var skill in skills)
            {
                var v = values.GetValueOrDefault(skill);
                var before = (int)Math.Round(v.P);
                if (!attempt.Resolved) v.P *= 0.85;
                else
                {
                    var target = difficulty * 25 * (attempt.Score ?? 0) / 100.0;
                    if (target > v.P) v.P += (repeat ? 0.1 : 0.4) * (target - v.P);
                }
                changed.Add(new(skill, before, (int)Math.Round(v.P)));
                values[skill] = (v.P, v.Attempts + 1, v.Resolved + (attempt.Resolved ? 1 : 0), v.Hints + attempt.Hints, attempt.EndedAt);
            }
            if (attempt.Resolved) solved.Add(attempt.ExerciseId);
            changes[attempt.Id] = [.. changed];
        }
        Answered(DateTimeOffset.MaxValue);
        return (values.Select(v => new SkillState(v.Key, (int)Math.Round(v.Value.P), v.Value.Attempts, v.Value.Resolved, v.Value.Hints, v.Value.Last,
                tally.GetValueOrDefault(v.Key).Asked, tally.GetValueOrDefault(v.Key).Right))
            .OrderByDescending(s => s.Proficiency).ThenBy(s => s.Skill).ToArray(), changes);
    }

    public static Dashboard Dashboard(List<AttemptRecord> attempts, ExerciseLibrary library, DateTimeOffset now,
        IEnumerable<QuestionAnswer>? answers = null)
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

        return new Dashboard(xp, level, xp - floor, 100 * level * level - floor, solvedIds.Count, completed.Count, streak, minutes,
            Skills(attempts, library, answers), achievements, next);
    }
}
