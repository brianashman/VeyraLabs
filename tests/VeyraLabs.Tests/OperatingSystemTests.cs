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
}
