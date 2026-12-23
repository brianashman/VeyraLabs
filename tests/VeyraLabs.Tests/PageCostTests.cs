using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public class PageCostTests
{
    // The chosen system is read from the database, so asking once per question made a page take most of a second.
    [Fact]
    public void Pages_read_the_chosen_system_a_few_times_not_once_per_item()
    {
        var library = new ExerciseLibrary();
        var reads = 0;
        library.Chosen = () => { reads++; return "linux"; };

        Rooms.Build(library, [], [], []);
        Assert.InRange(reads, 1, 10);

        reads = 0;
        Scoring.Dashboard([], library, DateTimeOffset.UtcNow);
        Assert.InRange(reads, 1, 30);
    }
}
