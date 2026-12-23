using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Services;

public sealed record WalkStepView(string Kind, string Command, string Why, bool Ran, string Output, string Reading);

/// <summary>Another problem on the same subject, to do alone afterwards.</summary>
public sealed record WalkNext(string ExerciseId, string Title, int Difficulty, int EstimatedMinutes);

public sealed record WalkView(string Unavailable, bool Started, int Done, int Total, WalkStepView[] Steps, WalkNext? Next);

public sealed record WalkRequest(int Step, bool After = false, string? Text = null);

/// <summary>By is the model that wrote the text, or empty when the application did. Note says why it did.</summary>
public sealed record WalkSay(string Text, string By, string Note);

/// <summary>
/// Plays a problem's tested solution on the learner's own simulated server, one step at a time. The commands come from
/// <see cref="WalkPlan"/> and never from a model. A model only says why a step is taken and what its output shows.
/// </summary>
public sealed partial class Walkthroughs(AttemptService attempts, TerminalRegistry terminals, Store store, ExerciseLibrary library, AiClient ai)
{
    public const string Started = "Walkthrough started";
    public const string Ran = "Walkthrough ran a command";
    public const int MaximumQuestion = 500;
    private const int SaySeconds = 15;
    private const int OutputForModel = 1500;

    private readonly ConcurrentDictionary<string, SemaphoreSlim> _running = new();

    private static readonly JsonObject SaySchema = new()
    {
        ["type"] = "object",
        ["additionalProperties"] = false,
        ["required"] = new JsonArray("say"),
        ["properties"] = new JsonObject { ["say"] = new JsonObject { ["type"] = "string" } },
    };

    public WalkView Get(string id)
    {
        var (attempt, exercise) = Find(id);
        var events = store.Events(id);
        var started = events.Any(e => e.Action == Started);
        var reason = Unavailable(attempt, exercise, out var plan);
        if (reason.Length > 0 && !started) return new(reason, false, 0, 0, [], null);

        var ran = Commands(events);
        var done = Math.Min(ran.Length, plan.Length);
        // Only the steps taken and the next one are sent, so the rest of the fix is not on screen before its time.
        var shown = plan.Take(done + 1).Select((s, i) => i < done
            ? new WalkStepView(s.Kind, s.Command, s.Why, true, ran[i], s.Reading)
            : new WalkStepView(s.Kind, s.Command, s.Why, false, "", "")).ToArray();
        return new(reason, started, done, plan.Length, shown, started && (done == plan.Length || attempt.Status != "active") ? Next(exercise) : null);
    }

    public WalkView Start(string id)
    {
        var (attempt, exercise) = Find(id);
        if (Unavailable(attempt, exercise, out _) is { Length: > 0 } reason) throw new LabException(reason, 409);
        if (!store.Events(id).Any(e => e.Action == Started))
            store.AddEvent(id, Started, "This attempt now counts as practice, not as solved.");
        return Get(id);
    }

    public async Task<WalkView> RunAsync(string id, int step, CancellationToken cancel)
    {
        var gate = _running.GetOrAdd(id, _ => new(1, 1));
        await gate.WaitAsync(cancel);
        try
        {
            var plan = Open(id);
            var done = Commands(store.Events(id)).Length;
            if (step != done || step >= plan.Length) throw new LabException("That step is not the next one. Reload the page.", 409);
            var output = terminals.Type(id, plan[step].Command);
            store.AddEvent(id, Ran, $"$ {plan[step].Command}\n{output}".TrimEnd());
            return Get(id);
        }
        finally { gate.Release(); }
    }

    /// <summary>What to say before a step is run, or about the output it gave.</summary>
    public async Task<WalkSay> SayAsync(string id, int step, bool after, CancellationToken cancel)
    {
        var (attempt, exercise) = Find(id);
        var plan = WalkPlan.For(exercise);
        var ran = Commands(store.Events(id));
        if (step < 0 || step >= plan.Length || step > ran.Length || (after && step >= ran.Length))
            throw new LabException("There is nothing to explain for that step yet.", 409);
        var at = plan[step];
        var written = after ? at.Reading : at.Why;
        // Silence from a command that changes something means one thing, which a model should not be left to guess at.
        if (after && ran[step].Length == 0)
            return new(at.Kind == "change" ? "It printed nothing, which is how this command says it worked." : "It printed nothing: there was nothing to show.", "", "");

        var settings = store.AiSettings();
        try
        {
            var model = await ai.ResolveModelAsync(settings, cancel);
            var quick = settings with { Temperature = 0.2, MaxTokens = 400, TimeoutSeconds = Math.Min(settings.TimeoutSeconds, SaySeconds) };
            using var json = await ai.CompleteJsonAsync(quick, model,
                [new("system", after ? AfterInstructions : BeforeInstructions), new("user", Facts(exercise, plan, step, after ? ran[step] : null))],
                "walk_say", SaySchema, cancel, think: false);
            var text = json.RootElement.TryGetProperty("say", out var p) && p.ValueKind == JsonValueKind.String ? p.GetString()!.Trim() : "";
            return Usable(text, at, after ? ran[step] : null, exercise.Ticket)
                ? new(text, model, "")
                : new(written, "", $"What {model} wrote did not pass the app's checks, so this is the app's own wording.");
        }
        catch (LabException e) { return new(written, "", $"No model wrote this ({e.Message})"); }
    }

    public async IAsyncEnumerable<string> AskAsync(string id, int step, string? question, [EnumeratorCancellation] CancellationToken cancel)
    {
        var text = (question ?? "").Trim();
        if (text.Length is 0 or > MaximumQuestion) throw new LabException($"Ask in up to {MaximumQuestion} characters.");
        var (_, exercise) = Find(id);
        var plan = WalkPlan.For(exercise);
        var ran = Commands(store.Events(id));
        if (step < 0 || step >= plan.Length || step > ran.Length) throw new LabException("That step has not been reached.", 409);
        var settings = store.AiSettings();
        var model = await ai.ResolveModelAsync(settings, cancel);
        var thinking = new Tutor.ThinkFilter();
        await foreach (var piece in ai.StreamAsync(settings, model,
            [new("system", AskInstructions), new("user", $"{Facts(exercise, plan, step, step < ran.Length ? ran[step] : null)}\n\nThe learner asks: {text}")], cancel))
            if (thinking.Push(piece) is { Length: > 0 } visible) yield return visible;
        if (thinking.Flush() is { Length: > 0 } rest) yield return rest;
    }

    private const string BeforeInstructions =
        "You guide a learner who is watching a fix on a Linux server. In at most two short sentences of plain English, say what " +
        "the next command is meant to find out or change, and why that matters for the ticket. Speak as \"we\". Do not quote or " +
        "suggest any command. Do not guess what the output will be. Never say what the ticket mentions or leaves out. " +
        "If no change has been run yet, nothing is fixed yet. Answer as JSON with one field, say.";

    private const string AfterInstructions =
        "You guide a learner who is watching a fix on a Linux server. A command has just run. In at most three short sentences of " +
        "plain English, say what its output shows that matters for the ticket, naming the exact words or values in the output that " +
        "show it. Say only what the output shows, and follow any note given. Never say what the ticket mentions " +
        "or leaves out. If it shows nothing wrong, say so. Do not suggest commands. Answer as JSON with one field, say.";

    private const string AskInstructions =
        "You guide a learner who is watching a fix on a Linux server. Answer their question about the current step in a few short " +
        "sentences of plain English. Rely on the facts and output given. If they do not answer it, say that you cannot tell from here.";

    private static string Facts(ExerciseDefinition exercise, WalkStep[] plan, int at, string? output)
    {
        var step = plan[at];
        var changed = plan.Take(at).Where(s => s.Kind == "change").Select(s => s.Command).ToArray();
        var shown = output is null ? "" : output.Length > OutputForModel ? output[..OutputForModel] : output;
        return $"""
            The ticket: {exercise.Ticket}
            What the app knows is wrong, which the ticket does not say: {exercise.RootCause}
            Changes already run: {(changed.Length == 0 ? "none, so nothing has been fixed yet" : string.Join("; ", changed))}
            This step: {(step.Kind == "change" ? "a change that is part of the fix" : step.Kind == "confirm" ? "a second look, after the fix" : "a look, which changes nothing")}
            The app's note on it: {step.Why}
            The command: {step.Command}
            {string.Join('\n', Notes(step.Command, shown))}
            """ + (output is null ? "\nIt has not been run yet." : $"\nIts real output:\n{(shown.Length == 0 ? "(nothing)" : shown)}");
    }

    /// <summary>What a small model is known to get wrong, said outright when the command or output calls for it.</summary>
    private static IEnumerable<string> Notes(string command, string output)
    {
        if (output.Contains("inactive (dead)") && output.Contains("Finished "))
            yield return "Note: this is a one-shot job. \"inactive (dead)\" after \"Finished\" means its last run succeeded and it is waiting for the next.";
        if (command.Contains("g+s") || command.Contains("chmod 2") || GroupSetgid().IsMatch(output))
            yield return "Note: an s in the group permissions is the setgid bit, so new files take the folder's group. It is not the sticky bit.";
        if (command.Contains("chage"))
            yield return "Note: chage -E is about when the whole account expires, not the password. A date in the past means it has expired.";
    }

    /// <summary>
    /// Refuses text that is empty, long, holds a block of code, names a command that neither the step, its output nor the
    /// ticket names, or gives a mode that neither the output nor the command holds.
    /// </summary>
    public static bool Usable(string text, WalkStep step, string? output, string ticket = "")
    {
        if (text.Length is < 15 or > 600 || text.Contains("```")) return false;
        var seen = $"{step.Command}\n{output}";
        var named = $"{seen}\n{ticket}";
        if (OtherCommands().Matches(text).Any(m => !named.Contains(m.Value, StringComparison.Ordinal))) return false;
        return output is null || Modes().Matches(text).All(m => seen.Contains(m.Value, StringComparison.Ordinal));
    }

    [GeneratedRegex(@"[-d]...r.[sS]")]
    private static partial Regex GroupSetgid();

    [GeneratedRegex(@"\b(chmod|chown|chgrp|usermod|gpasswd|systemctl|journalctl|sed|nano|rm|sudo|apt|kill|reboot)\b")]
    private static partial Regex OtherCommands();

    [GeneratedRegex(@"\b[0-7]{3,4}\b|[-dl][-r][-w][-xsS][-r][-w][-xsS][-r][-w][-xtT]")]
    private static partial Regex Modes();

    private static string[] Commands(AttemptEvent[] events)
    {
        // Starting over puts the server back, and the walkthrough with it.
        var from = Array.FindLastIndex(events, e => e.Action == "Started over");
        return events.Skip(from + 1).Where(e => e.Action == Ran)
            .Select(e => e.Result.IndexOf('\n') is var at and >= 0 ? e.Result[(at + 1)..] : "").ToArray();
    }

    private (AttemptRecord, ExerciseDefinition) Find(string id)
    {
        var attempt = attempts.Find(id);
        return (attempt, ExerciseLibrary.Instantiate(attempts.Exercise(attempt), attempt.Seed));
    }

    private WalkStep[] Open(string id)
    {
        var (attempt, exercise) = Find(id);
        if (Unavailable(attempt, exercise, out var plan) is { Length: > 0 } reason) throw new LabException(reason, 409);
        if (!store.Events(id).Any(e => e.Action == Started)) throw new LabException("Choose \"Walk me through it\" first.", 409);
        return plan;
    }

    private static string Unavailable(AttemptRecord attempt, ExerciseDefinition exercise, out WalkStep[] plan)
    {
        plan = WalkPlan.For(exercise);
        return attempt.Status != "active" ? "This attempt is no longer active."
            : attempt.LabId is not null ? "Walkthroughs run on the simulated server only, for now."
            : exercise.Project ? "A project is yours to design, so it has no walkthrough."
            : plan.Length == 0 ? "This problem has no tested solution to play."
            : "";
    }

    /// <summary>A problem on the same subject that has not been solved, one never tried if there is one.</summary>
    private WalkNext? Next(ExerciseDefinition current)
    {
        var topics = LabPicker.TopicsOf(current);
        var tried = store.Attempts().ToLookup(a => a.ExerciseId);
        return library.BuiltIn
            .Where(p => p.Id != current.Id && p.Os == current.Os && !tried[p.Id].Any(a => a.Resolved))
            .Select(p => (Problem: p, Shared: LabPicker.TopicsOf(p).Intersect(topics).Count(), Skills: p.Skills.Intersect(current.Skills).Count()))
            .Where(c => c.Shared > 0 || c.Skills > 0)
            .OrderByDescending(c => c.Shared).ThenBy(c => tried[c.Problem.Id].Any()).ThenByDescending(c => c.Skills)
            .ThenBy(c => Math.Abs(c.Problem.Difficulty - current.Difficulty)).ThenBy(c => c.Problem.Id, StringComparer.Ordinal)
            .Select(c => new WalkNext(c.Problem.Id, ExerciseLibrary.Instantiate(c.Problem, 0).Title, c.Problem.Difficulty, c.Problem.EstimatedMinutes))
            .FirstOrDefault();
    }
}
