using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Investigations;

/// <summary>Answers are compared with Veyra's record of the incident. No model takes part.</summary>
public static partial class Grading
{
    public static bool Correct(CaseQuestion question, string given)
    {
        if (string.IsNullOrWhiteSpace(given)) return false;
        given = given.Trim();
        var answer = question.Answer;
        return question.Type switch
        {
            "recordSelection" => given == answer || question.Evidence.Contains(given),
            "integer" => long.TryParse(given, NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var n)
                         && n.ToString(CultureInfo.InvariantCulture) == answer,
            "ipAddress" => IPAddress.TryParse(given, out var a) && IPAddress.TryParse(answer, out var b)
                           && Plain(a).Equals(Plain(b)),
            "account" => Same(Account(given), Account(answer)),
            "host" => Same(given.Split('.')[0], answer.Split('.')[0]),
            "text" => Same(Command(given), Command(answer)),
            _ => Same(given, answer),
        };
    }

    /// <summary>Resolved means at least three in four answers are right. Hints cost the same as on server problems.</summary>
    public static ScoreCard Score(int difficulty, QuestionResult[] results, int hints, bool solvedBefore)
    {
        var right = results.Count(r => r.Correct);
        var resolved = right * 4 >= results.Length * 3;
        var breakdown = new List<ScoreLine> { new($"Answers matching the record: {right} of {results.Length}", (int)Math.Round(100.0 * right / results.Length)) };
        if (hints > 0) breakdown.Add(new($"Hints used: {hints}", -Scoring.HintPenalty * hints));
        var score = Math.Clamp(breakdown.Sum(b => b.Points), 0, 100);
        if (!resolved && score > Scoring.UnresolvedCap)
        {
            breakdown.Add(new($"Fewer than three in four right: capped at {Scoring.UnresolvedCap}", Scoring.UnresolvedCap - score));
            score = Scoring.UnresolvedCap;
        }
        var xp = 0;
        if (resolved)
        {
            xp = difficulty * score / 2;
            if (hints == 0 && right == results.Length) xp += difficulty * 25;
            if (solvedBefore) xp /= 4;
        }
        var checks = results.Select(r => new CheckOutcome(r.Id, r.Prompt, r.Correct, false)).ToArray();
        return new ScoreCard(resolved, score, xp, checks, [.. breakdown]);
    }

    private static IPAddress Plain(IPAddress address) => address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address;

    private static bool Same(string a, string b) => a.Equals(b, StringComparison.OrdinalIgnoreCase);

    // "DOMAIN\name" and "name@domain" both mean the account "name".
    private static string Account(string value) => value[(value.LastIndexOf('\\') + 1)..].Split('@')[0];

    // A command line counts however the program was spelled: with or without quotes, path or ".exe".
    private static string Command(string value)
    {
        var words = Spaces().Replace(value.Replace("\"", ""), " ").Trim();
        return Program().Replace(words, "$1");
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"^(?:[a-z]:\\(?:(?:(?!\.exe\s)[^\\/:])+\\)*)?([^\\\s]+?)(?:\.exe)?(?=\s|$)", RegexOptions.IgnoreCase)]
    private static partial Regex Program();
}
