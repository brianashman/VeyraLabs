namespace VeyraLabs.Api.Questions;

/// <summary>How well one question is remembered: days until recall falls to 90%, how hard it is, and when to ask again.</summary>
public sealed record Memory(double Stability, double Difficulty, DateTimeOffset LastSeen, DateTimeOffset Due, bool Missed)
{
    /// <summary>The estimated chance of still recalling it, counting whole days.</summary>
    public double Recall(DateTimeOffset now) => ReviewSchedule.Recall(Stability, Math.Max(0, (now - LastSeen).Days));
}

/// <summary>
/// Spaced repetition with FSRS-6 and its default parameters, following py-fsrs (MIT,
/// github.com/open-spaced-repetition/py-fsrs). Nothing is stored: the schedule is replayed from the answers, so
/// it also covers what was answered before there was a schedule.
/// </summary>
public static class ReviewSchedule
{
    private static readonly double[] W =
    [
        0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
        1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
    ];

    private const int Again = 1, Hard = 2, Good = 3, Easy = 4;
    private const double Retention = 0.9;
    private const int LongestDays = 36500;
    private static readonly double Decay = -W[20];
    private static readonly double Factor = Math.Pow(0.9, 1 / Decay) - 1;

    internal static double Recall(double stability, int days) => Math.Pow(1 + Factor * days / stability, Decay);

    /// <summary>The state of every question answered so far. <paramref name="answers"/> are oldest first.</summary>
    public static Dictionary<string, Memory> From(IEnumerable<QuestionAnswer> answers)
    {
        var memories = new Dictionary<string, Memory>();
        foreach (var a in answers)
            memories[a.QuestionId] = After(memories.GetValueOrDefault(a.QuestionId), a.Correct, a.Hinted, a.At);
        return memories;
    }

    /// <summary>A wrong answer counts as forgotten and is due at once; a right one after a hint counts as hard.</summary>
    public static Memory After(Memory? before, bool correct, bool hinted, DateTimeOffset at)
    {
        var rating = !correct ? Again : hinted ? Hard : Good;
        double stability, difficulty;
        if (before is null)
        {
            stability = W[rating - 1];
            difficulty = Math.Clamp(Initial(rating), 1, 10);
        }
        else
        {
            var days = (at - before.LastSeen).Days;
            stability = days < 1 ? SameDay(before.Stability, rating)
                : rating == Again ? Forgotten(before.Difficulty, before.Stability, Recall(before.Stability, days))
                : Remembered(before.Difficulty, before.Stability, Recall(before.Stability, days), rating);
            difficulty = Next(before.Difficulty, rating);
        }
        stability = Math.Max(stability, 0.001);
        var interval = Math.Clamp(Math.Round(stability / Factor * (Math.Pow(Retention, 1 / Decay) - 1)), 1, LongestDays);
        return new(stability, difficulty, at, correct ? at.AddDays(interval) : at, !correct);
    }

    private static double Initial(int rating) => W[4] - Math.Exp(W[5] * (rating - 1)) + 1;

    private static double Next(double difficulty, int rating)
    {
        var damped = difficulty + (10 - difficulty) * (-(W[6] * (rating - Good))) / 9;
        return Math.Clamp(W[7] * Initial(Easy) + (1 - W[7]) * damped, 1, 10);
    }

    private static double SameDay(double stability, int rating)
    {
        var growth = Math.Exp(W[17] * (rating - Good + W[18])) * Math.Pow(stability, -W[19]);
        return stability * (rating == Again ? growth : Math.Max(growth, 1));
    }

    private static double Forgotten(double difficulty, double stability, double recall) => Math.Min(
        W[11] * Math.Pow(difficulty, -W[12]) * (Math.Pow(stability + 1, W[13]) - 1) * Math.Exp((1 - recall) * W[14]),
        stability / Math.Exp(W[17] * W[18]));

    private static double Remembered(double difficulty, double stability, double recall, int rating) => stability *
        (1 + Math.Exp(W[8]) * (11 - difficulty) * Math.Pow(stability, -W[9]) * (Math.Exp((1 - recall) * W[10]) - 1)
             * (rating == Hard ? W[15] : 1));
}
