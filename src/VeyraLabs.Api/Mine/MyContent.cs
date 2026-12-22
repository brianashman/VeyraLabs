using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Api.Mine;

/// <summary>
/// Your own features go here. Write a method like the examples, add it to the list above them, then restart.
/// "dotnet test tests/VeyraLabs.Tests" says what is wrong with anything you added.
/// </summary>
public static class MyContent
{
    // Problems to show under Problems (or Projects, with Project = true). For example: [ExampleProblem()]
    public static ExerciseDefinition[] Problems() => [];

    // Questions to show under Questions. For example: [ExampleQuestion()]
    public static Question[] Questions() => [];

    // Lessons to show under Learn. For example: [ExampleLesson()]
    public static Lesson[] Lessons() => [];

    // Your own API addresses, all under /api. This one is http://localhost:5180/api/mine/hello
    public static void Endpoints(RouteGroupBuilder api)
    {
        api.MapGet("/mine/hello", () => Results.Text("Hello from your code."));
    }

    public static ExerciseDefinition ExampleProblem() => new()
    {
        Id = "mine-locked-folder", // never change an id once you have played it
        Version = 1,
        Title = "The team cannot save reports",
        Category = "Users and groups",
        Difficulty = 1, // 1 to 4
        Variables = new() { ["user"] = ["maria", "sam", "priya"] }, // {user} is one of these
        Ticket = "{user} cannot save anything in /srv/reports since this morning.",
        LearningObjectives = ["Read a folder's group and mode"],
        Skills = ["linux-permissions"],
        Operations = [Do.InstallSharedFolder(), Do.FolderAccess("reports", "750")],
        Checks =
        [
            Expect.CanAddFiles("{user}", "{user} can add files"),
            Expect.FolderPrivate("The folder stays closed to outsiders").Keep(),
        ],
        Hints = ["Look at the folder itself: ls -ld /srv/reports"],
        RootCause = "The reports group had lost write permission on /srv/reports. chmod g+w restores it.",
    };

    public static Question ExampleQuestion() => Ask.Question("sticky-bit", "linux-permissions", 2,
        "What does the sticky bit on a folder do?",
        "Only a file's owner can delete or rename it",
        ["New files take the folder's group", "Files in it cannot be changed", "It keeps the folder in memory"],
        "Think about /tmp, where everyone can write.",
        "In a folder like /tmp it stops people removing each other's files.");

    public static Lesson ExampleLesson() => new(
        Id: "mine-sticky-bit",
        Order: 100, // where it comes in the list
        Title: "The sticky bit",
        Skill: "linux-permissions",
        Difficulty: 2,
        Minutes: 5,
        Summary: "Why people cannot delete each other's files in /tmp.",
        After: [], // ids of lessons to read first
        Parts:
        [
            new("What it does", ["In a folder with the sticky bit, only a file's owner can delete or rename it."],
                Walk: [new("ls -ld /tmp", "drwxrwxrwt 12 root root 4096 /tmp", "The t at the end is the sticky bit.")]),
        ],
        Checks:
        [
            new("who", "Who can delete your file in /tmp?", "You and root", ["Anyone", "Nobody", "Only your group"],
                "The sticky bit limits deleting to the owner, the folder's owner and root."),
        ],
        Practice: ["share-new-files"]); // ids of problems to try afterwards, at least one
}
