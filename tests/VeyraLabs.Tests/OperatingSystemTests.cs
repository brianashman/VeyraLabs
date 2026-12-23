using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public class OperatingSystemTests
{
    [Fact]
    public void Content_that_does_not_name_a_system_is_for_Linux()
    {
        var library = new ExerciseLibrary();
        Assert.All(library.All.Concat(library.Projects), e => Assert.Equal("linux", e.Os));
        Assert.All(LessonLibrary.All.Where(l => !l.Id.StartsWith("rocky-", StringComparison.Ordinal) && (!l.Id.StartsWith("windows-", StringComparison.Ordinal) || l.Id == "windows-signins")), l => Assert.Equal("linux", l.Os));
        Assert.All(QuestionBank.All.Where(q => !q.Id.StartsWith("bank.win-", StringComparison.Ordinal) && !q.Id.StartsWith("bank.rocky-", StringComparison.Ordinal)), q => Assert.Equal("linux", q.Os));
    }

    [Fact]
    public void A_system_with_nothing_to_show_leaves_the_lists_as_they_are()
    {
        var library = new ExerciseLibrary { Chosen = () => "solaris" };
        Assert.Equal("linux", library.Os);
        Assert.NotEmpty(library.All);
    }

    [Fact]
    public void Lists_hold_only_the_chosen_systems_content()
    {
        OperatingSystems.Add(new("toy", "Toy", LinuxCatalog.Instance));
        var library = new ExerciseLibrary();
        var made = library.All.First() with { Id = "toy-problem", Os = "toy" };
        library.AddCustom(made);
        Assert.DoesNotContain(library.All, e => e.Os == "toy");

        library.Chosen = () => "toy";
        Assert.Equal("toy-problem", Assert.Single(library.All).Id);
        Assert.Empty(library.Projects);
        // The others are not offered, but history can still read them.
        Assert.NotNull(library.Find(new ExerciseLibrary().All.First().Id));
    }

    [Fact]
    public void Answers_about_one_system_do_not_break_the_score_while_another_is_chosen()
    {
        var library = new ExerciseLibrary { Chosen = () => "windows" };
        var linux = QuestionBank.All.First(q => q.Os == "linux");
        QuestionAnswer[] answers = [new(linux.Id, linux.Skill, 1, true, DateTimeOffset.UtcNow, linux.Prompt, linux.Answer, linux.Answer, "built in")];

        var dashboard = Scoring.Dashboard([], library, DateTimeOffset.UtcNow, answers);

        Assert.DoesNotContain(dashboard.Skills, s => s.Skill == linux.Skill);
    }

    // A made-up system with one operation and one check, to show that a second one needs no change to the Linux code.
    private sealed class ToyCatalog : ILabCatalog
    {
        public void ValidateOperation(StepSpec step) => Require(step.Op == "toy_break");
        public string ToScript(StepSpec step) => "break";
        public CheckProbe Probe(ConditionSpec check) { Require(check.Type == "toy_fixed"); return new("look", o => o == "fixed"); }
        private static void Require(bool approved) { if (!approved) throw new InvalidDataException("Not in the toy catalog."); }
    }

    [Fact]
    public void A_second_system_brings_its_own_operations_and_checks()
    {
        OperatingSystems.Add(new("sample", "Sample", new ToyCatalog()));
        var library = new ExerciseLibrary { Chosen = () => "sample" };
        var made = new ExerciseLibrary().All.First() with
        {
            Id = "sample-problem", Os = "sample", Variables = [], Approaches = [],
            Operations = [new() { Op = "toy_break" }], Checks = [new() { Id = "a", Type = "toy_fixed", Label = "Fixed" }],
        };

        library.AddCustom(made);

        Assert.Equal("sample-problem", Assert.Single(library.All).Id);
        Assert.Throws<InvalidDataException>(() => library.AddCustom(made with { Id = "wrong", Os = "linux" }));
        Assert.Throws<LabException>(() => VmwareLabs.Guest("sample"));
    }

    [Fact]
    public void A_lab_keeps_its_system()
    {
        var path = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName() + ".db");
        var store = new Store(path);
        var lab = new LabRecord("lab1", "Test VM", @"C:\t.vmx", "192.168.69.2", 22, "veyralab", "k", "f", "m", "u", DateTimeOffset.UtcNow);
        store.SaveLab(lab);
        store.SaveLab(lab with { Id = "lab2", Os = "toy" });
        Assert.Equal(["linux", "toy"], store.Labs().OrderBy(l => l.Id).Select(l => l.Os));
        store.DeleteLab("lab2");
        Assert.Equal("linux", Assert.Single(store.Labs()).Os);
    }
}
