using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public class PeopleTests
{
    [Fact]
    public void Every_problem_has_two_people_who_can_answer_every_question()
    {
        foreach (var os in new[] { "linux", "windows", "rocky" })
            foreach (var problem in new ExerciseLibrary { Chosen = () => os }.All)
                for (var seed = 0; seed < 4; seed++)
                {
                    var (user, manager, answers) = People.Of(problem, seed);
                    Assert.NotEqual(user.Name, manager.Name);
                    Assert.DoesNotContain('{', user.Name + manager.Name);
                    Assert.All(user.Questions.Concat(manager.Questions), q => Assert.False(string.IsNullOrWhiteSpace(answers[q.Id])));
                }
    }

    [Fact]
    public void The_name_in_the_ticket_is_the_one_who_answers()
    {
        var library = new ExerciseLibrary { Chosen = () => "linux" };
        var problem = library.All.First(e => e.Id == "account-expired");
        for (var seed = 0; seed < 8; seed++)
            Assert.StartsWith(People.Of(problem, seed).User.Name, ExerciseLibrary.Instantiate(problem, seed).Ticket);
    }

    [Theory]
    [InlineData("user", "Did you change something on it?", "changed")]
    [InlineData("user", "What have you tried so far?", "tried")]
    [InlineData("manager", "how urgent is this", "urgency")]
    [InlineData("manager", "tell me a joke", null)]
    public void A_typed_question_is_matched_without_a_model(string who, string text, string? topic)
    {
        var (user, manager, _) = People.Of(new ExerciseLibrary { Chosen = () => "linux" }.All.First(), 1);
        Assert.Equal(topic, People.ByWords(who == "user" ? user : manager, text)?.Id);
    }
}
