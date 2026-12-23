using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Services;

public sealed record PersonName(string? Name = null, string? Role = null);
public sealed record PersonSheet(string? Extends = null, PersonName? User = null, PersonName? Manager = null, Dictionary<string, string>? Answers = null);
public sealed record PeopleFile(PersonSheet Default, Dictionary<string, PersonSheet> Families);

public sealed record PersonQuestion(string Id, string Text);
public sealed record PersonAsked(string Question, string Answer);
/// <summary><c>Id</c> is "user" or "manager".</summary>
public sealed record Person(string Id, string Name, string Role, PersonQuestion[] Questions, PersonAsked[] Asked);
public sealed record AskPerson(string Person, string? Topic = null, string? Text = null);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(PeopleFile))]
[JsonSerializable(typeof(Person[]))]
[JsonSerializable(typeof(AskPerson))]
public sealed partial class PeopleJson : JsonSerializerContext;

/// <summary>
/// The people behind a ticket: whoever uses the server and their manager, who can be asked about it. Every answer is
/// written in People.json. A model only works out which question was meant, so it can never add or change a fact.
/// </summary>
public sealed class People(AttemptService attempts, Store store, AiClient ai)
{
    public const int MaximumQuestion = 300;
    private const string Unknown = "I don't know that one. You'll have to find out from the server.";
    private const string Said = "Asked ";

    public static readonly PersonQuestion[] ForUser =
    [
        new("use", "What do you use this for?"), new("when", "When did it last work?"), new("changed", "Did you change anything?"),
        new("tried", "What have you tried?"), new("affected", "Who else is affected?"),
    ];
    public static readonly PersonQuestion[] ForManager =
    [
        new("impact", "Why does this matter?"), new("urgency", "How urgent is it?"),
        new("limits", "Is there anything I must not do?"), new("done", "How will you know it is fixed?"),
    ];

    // Words that point at a question, for when no model answers.
    private static readonly (string Topic, string[] Words)[] Words =
    [
        ("changed", ["change", "edit", "touch", "update", "install"]), ("tried", ["tried", "try", "attempt"]),
        ("when", ["when", "since", "last work", "start"]), ("affected", ["who else", "anyone", "other people", "affect"]),
        ("done", ["fixed", "done", "success", "finished"]), ("limits", ["must not", "avoid", "allowed", "careful", "restrict"]),
        ("urgency", ["urgent", "deadline", "how soon", "priority"]), ("impact", ["matter", "impact", "cost", "important"]),
        ("use", ["use", "what do you do", "for"]),
    ];

    private static readonly PeopleFile Sheets = Load();

    private static PeopleFile Load()
    {
        using var stream = typeof(People).Assembly.GetManifestResourceStream("people.json")!;
        return JsonSerializer.Deserialize(stream, PeopleJson.Default.PeopleFile)!;
    }

    /// <summary>The family's sheet over what it extends over the default.</summary>
    private static (PersonName User, PersonName Manager, Dictionary<string, string> Answers) Sheet(string family)
    {
        var chain = new List<PersonSheet>();
        for (var name = family; name is not null && Sheets.Families.TryGetValue(name, out var sheet); name = sheet.Extends) chain.Add(sheet);
        chain.Add(Sheets.Default);
        chain.Reverse();
        PersonName user = new(), manager = new();
        var answers = new Dictionary<string, string>();
        foreach (var sheet in chain)
        {
            user = new(sheet.User?.Name ?? user.Name, sheet.User?.Role ?? user.Role);
            manager = new(sheet.Manager?.Name ?? manager.Name, sheet.Manager?.Role ?? manager.Role);
            foreach (var (topic, answer) in sheet.Answers ?? []) answers[topic] = answer;
        }
        return (user, manager, answers);
    }

    /// <summary>The two people for a problem as this seed wrote it. A name the ticket gives is used for them.</summary>
    public static (Person User, Person Manager, Dictionary<string, string> Answers) Of(ExerciseDefinition written, int seed)
    {
        var (user, manager, answers) = Sheet(written.Operations.FirstOrDefault()?.Op ?? "");
        var named = ExerciseLibrary.Instantiate(written with { Ticket = "{who}|{person}|{manager}" }, seed).Ticket.Split('|');
        string Or(string value, string fallback) => value.StartsWith('{') ? fallback : value;
        var userName = Or(named[0], Or(named[1], user.Name!));
        var managerName = Or(named[2], manager.Name!);
        return (new("user", userName, user.Role!, ForUser, []),
            new("manager", managerName == userName ? manager.Name! : managerName, manager.Role!, ForManager, []), answers);
    }

    public Person[] List(string id)
    {
        var attempt = attempts.Find(id);
        var exercise = attempts.Exercise(attempt);
        if (exercise.Project) return []; // a project's requirements are its brief
        var (user, manager, _) = Of(exercise, attempt.Seed);
        var events = store.Events(id);
        Person With(Person person) => person with
        {
            Asked = events.Where(e => e.Action == Said + person.Name && e.Result.Contains('\n'))
                .Select(e => e.Result.Split('\n', 2)).Select(p => new PersonAsked(p[0], p[1])).ToArray(),
        };
        return [With(user), With(manager)];
    }

    public async Task<Person[]> AskAsync(string id, AskPerson request, CancellationToken cancel)
    {
        var attempt = attempts.Find(id);
        if (attempt.Status != "active") throw new LabException("This attempt is no longer active.", 409);
        var exercise = attempts.Exercise(attempt);
        if (exercise.Project) throw new LabException("A project has its brief instead.", 409);
        var (user, manager, answers) = Of(exercise, attempt.Seed);
        var person = request.Person == "user" ? user : request.Person == "manager" ? manager
            : throw new LabException("There is nobody of that name.", 404);

        var question = person.Questions.FirstOrDefault(q => q.Id == request.Topic);
        var text = question?.Text ?? (request.Text ?? "").ReplaceLineEndings(" ").Trim();
        if (text.Length is 0 or > MaximumQuestion) throw new LabException($"Ask in up to {MaximumQuestion} characters.");
        question ??= await MeantAsync(person, text, cancel);
        store.AddEvent(id, Said + person.Name, $"{text}\n{(question is null ? Unknown : answers[question.Id])}");
        return List(id);
    }

    private async Task<PersonQuestion?> MeantAsync(Person person, string text, CancellationToken cancel)
    {
        var settings = store.AiSettings();
        try
        {
            var model = await ai.ResolveModelAsync(settings, cancel);
            var schema = new JsonObject
            {
                ["type"] = "object",
                ["additionalProperties"] = false,
                ["required"] = new JsonArray("topic"),
                ["properties"] = new JsonObject
                {
                    ["topic"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["enum"] = new JsonArray([.. person.Questions.Select(q => (JsonNode)q.Id), "none"]),
                    },
                },
            };
            using var json = await ai.CompleteJsonAsync(settings with { Temperature = 0, MaxTokens = 100, TimeoutSeconds = Math.Min(settings.TimeoutSeconds, 15) }, model,
                [new("system", "Match what was asked to the one listed question that means the same, or \"none\". Answer as JSON with one field, topic.\n"
                    + string.Join('\n', person.Questions.Select(q => $"{q.Id}: {q.Text} (often worded with: {string.Join(", ", Words.First(w => w.Topic == q.Id).Words)})"))), new("user", text)],
                "person_topic", schema, cancel, think: false);
            var topic = json.RootElement.TryGetProperty("topic", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : null;
            return person.Questions.FirstOrDefault(q => q.Id == topic);
        }
        catch (LabException) { return ByWords(person, text); }
    }

    public static PersonQuestion? ByWords(Person person, string text) =>
        Words.Where(w => w.Words.Any(word => text.Contains(word, StringComparison.OrdinalIgnoreCase)))
            .Select(w => person.Questions.FirstOrDefault(q => q.Id == w.Topic)).FirstOrDefault(q => q is not null);
}
