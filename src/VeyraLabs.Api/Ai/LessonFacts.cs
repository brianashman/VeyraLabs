using System.Text.RegularExpressions;
using VeyraLabs.Api.Learning;

namespace VeyraLabs.Api.Ai;

/// <summary>
/// The parts of the app's own lessons that match what was asked, so the model answers from checked text instead of
/// memory. It looks only at the question, never at the open problem, so it cannot point at that problem's cause.
/// </summary>
public static partial class LessonFacts
{
    private const int Most = 2;

    private static readonly HashSet<string> Ignored =
    [
        "what", "which", "when", "where", "does", "that", "this", "with", "from", "have", "should", "could", "would", "there", "their",
        "then", "them", "they", "into", "still", "first", "added", "line", "correct", "check", "mean", "tell", "instead", "being",
        "after", "before", "keep", "server", "service", "command", "problem", "lesson", "explain", "work", "using",
        "how", "are", "you", "the", "and", "can", "why", "for", "not", "but", "one", "today", "hello", "please", "its", "about", "see", "get",
    ];

    [GeneratedRegex(@"[a-z0-9]{3,}")]
    private static partial Regex Word();

    private static HashSet<string> Words(string text) =>
        // Plurals and singulars meet: "addresses" and "address" are one word here.
        Word().Matches(text.ToLowerInvariant()).Select(m => m.Value.Length > 4 ? m.Value.TrimEnd('s').TrimEnd('e') : m.Value).ToHashSet();

    private static readonly HashSet<string> Skip = Words(string.Join(' ', Ignored));

    private static readonly Lazy<(string Title, string Text, HashSet<string> Words, HashSet<string> Heading)[]> Parts = new(() =>
    [
        .. LessonLibrary.All.SelectMany(l => l.Parts.Select(p =>
        {
            var text = string.Join('\n', p.Text) + string.Concat((p.Walk ?? []).Select(w => $"\n$ {w.Command}\n{w.Output}\n{w.Note}"));
            return ($"Lesson: {l.Title}, {p.Title}", text, Words(text), Words($"{l.Title} {p.Title}"));
        })),
    ]);

    public static Record[] For(string question)
    {
        var asked = Words(question);
        asked.ExceptWith(Skip);
        // A word few parts use says far more than one most of them use.
        var weight = asked.ToDictionary(w => w, w => Math.Log((Parts.Value.Length + 1.0) / (1 + Parts.Value.Count(p => p.Words.Contains(w)))));
        return [.. Parts.Value
            .Select(p => (p, Score: asked.Where(p.Words.Contains).Sum(w => weight[w] * (p.Heading.Contains(w) ? 2 : 1)),
                Hits: asked.Count(p.Words.Contains)))
            .Where(p => p.Hits >= 2 && p.Score >= 3.5)
            .OrderByDescending(p => p.Score).Take(Most)
            .Select(p => new Record(p.p.Title, p.p.Text))];
    }
}
