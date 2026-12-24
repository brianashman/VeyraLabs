using Veyra.Labs.Environments;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Services;

// Checking and scoring a problem, kept apart from the app's storage so that the browser demo (demo/) runs the same code.

public sealed record CheckOutcome(string Id, string Label, bool Passed, bool Collateral);
public sealed record ScoreLine(string Label, int Points);
public sealed record ScoreCard(bool Resolved, int Score, int Xp, CheckOutcome[] Checks, ScoreLine[] Breakdown);

public static partial class Scoring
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

    /// <summary>An unsolved card never scores lower than the work already shown, and never higher than unsolved work can.</summary>
    public static ScoreCard KeepShownWork(ScoreCard now, ScoreCard shown)
    {
        var score = Math.Min(shown.Score, UnresolvedCap);
        return now.Resolved || score <= now.Score ? now
            : now with { Score = score, Breakdown = [.. now.Breakdown, new("Work shown before the restart", score - now.Score)] };
    }
}

public static class LabChecks
{
    public static async Task<CheckOutcome[]> RunAsync(ILab lab, ILabCatalog catalog, ExerciseDefinition exercise)
    {
        var probes = exercise.Checks.Select(c => catalog.Probe(c.Condition)).ToArray();
        var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
        return exercise.Checks.Select((check, i) => new CheckOutcome(check.Id, check.Label, probes[i].Passes(outputs[i]), check.Collateral)).ToArray();
    }
}
