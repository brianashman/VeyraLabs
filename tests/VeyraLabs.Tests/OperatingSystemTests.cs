using VeyraLabs.Api;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Tests;

public class OperatingSystemTests
{
    [Fact]
    public void Content_that_does_not_name_a_system_is_for_Linux()
    {
        var library = new ExerciseLibrary();
        Assert.All(library.All.Concat(library.Projects), e => Assert.Equal("linux", e.Os));
        Assert.All(LessonLibrary.All, l => Assert.Equal("linux", l.Os));
        Assert.All(QuestionBank.All, q => Assert.Equal("linux", q.Os));
    }

    [Fact]
    public void A_system_with_nothing_to_show_leaves_the_lists_as_they_are()
    {
        var library = new ExerciseLibrary { Chosen = () => "windows" };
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
}
