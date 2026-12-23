using VeyraLabs.Api.Drills;

namespace VeyraLabs.Tests;

public class DrillTests
{
    [Fact]
    public void Every_drill_can_be_made_and_its_own_answers_are_right()
    {
        Assert.Equal(Drills.All.Length, Drills.All.Select(k => k.Id).Distinct().Count());
        foreach (var kind in Drills.All)
            for (var seed = 1; seed <= 500; seed++)
            {
                var drill = kind.Make(new Random(seed));
                Assert.NotEmpty(drill.Fields);
                Assert.NotEmpty(drill.Explanation);
                Assert.All(drill.Fields, f =>
                {
                    Assert.True(Drills.Matches(f, f.Answer), $"{kind.Id} {seed}: {f.Answer}");
                    if (f.Kind == "choice") Assert.Contains(f.Answer, f.Choices!);
                });
                var again = kind.Make(new Random(seed));
                Assert.Equal(drill.Prompt + drill.Output, again.Prompt + again.Output);
            }
    }

    [Theory]
    [InlineData("ipv4", "10.0.0.1", " 10.0.0.1 ", true)]
    [InlineData("ipv4", "10.0.0.1", "10.1", false)]
    [InlineData("number", "24", "/24", true)]
    [InlineData("number", "24", "25", false)]
    [InlineData("text", "host.example.com", "Host.Example.com.", true)]
    public void Answers_are_compared_exactly(string kind, string answer, string given, bool right) =>
        Assert.Equal(right, Drills.Matches(new("x", answer, kind), given));
}
