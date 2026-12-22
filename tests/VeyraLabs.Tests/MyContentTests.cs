using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Mine;

namespace VeyraLabs.Tests;

/// <summary>Checks what is in Mine/MyContent.cs, and that its examples still work.</summary>
public sealed class MyContentTests
{
    [Fact]
    public async Task Every_problem_starts_broken()
    {
        foreach (var definition in MyContent.Problems().Append(MyContent.ExampleProblem()))
        {
            ExerciseLibrary.Validate(definition);
            var exercise = ExerciseLibrary.Instantiate(definition, 1);
            var lab = new SimulatedLab();
            foreach (var step in exercise.Operations) lab.Machine.Apply(step);
            var goals = exercise.Checks.Where(c => !c.Collateral).Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
            var output = await lab.RunChecksAsync(goals.Select(g => g.Command).ToArray(), default);
            Assert.All(goals.Zip(output), g => Assert.False(g.First.Passes(g.Second), $"{definition.Id} is already solved: {g.First.Command}"));
        }
    }

    [Fact]
    public void Every_question_has_four_choices()
    {
        Assert.All(MyContent.Questions().Append(MyContent.ExampleQuestion()), q =>
        {
            Assert.Equal(4, q.Wrong.Append(q.Answer).Distinct().Count());
            Assert.InRange(q.Difficulty, 1, 3);
        });
    }
}
