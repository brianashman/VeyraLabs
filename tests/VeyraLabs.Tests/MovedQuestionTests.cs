using System.Text.RegularExpressions;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class MovedQuestionTests
{
    private static readonly string[] Moved =
    [
        "correlate", "logon-fail", "logon-ok", "logon-type-10", "logon-type-3", "lockout-event", "new-account-event",
        "local-admin-event", "new-admin-judge", "cleared-before", "log-cleared", "new-service",
    ];

    [Fact]
    public void Every_moved_question_is_now_a_Windows_one()
    {
        Assert.All(Moved, id =>
        {
            Assert.DoesNotContain(QuestionBank.All, q => q.Id == "bank." + id);
            var now = Assert.Single(QuestionBank.All, q => q.Id == QuestionBank.Current("bank." + id));
            Assert.Equal("bank.win-" + id, now.Id);
            Assert.Equal("windows", now.Os);
        });
        Assert.Equal("bank.evidence", QuestionBank.Current("bank.evidence"));
    }

    [Fact]
    public void No_Linux_question_is_about_Windows()
    {
        var windows = new Regex(@"\bWindows\b|Sysmon|\bevent \d{4}\b", RegexOptions.IgnoreCase);
        Assert.All(QuestionBank.All.Where(q => q.Os == "linux"),
            q => Assert.DoesNotMatch(windows, string.Join(' ', [q.Prompt, q.Answer, .. q.Wrong, q.Hint, q.Explanation])));
    }

    [Fact]
    public void An_answer_saved_under_the_old_id_still_counts()
    {
        var path = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName() + ".db");
        try
        {
            var store = new Store(path);
            var question = QuestionBank.All.Single(q => q.Id == "bank.win-logon-fail");
            store.AddQuestionAnswer(new("bank.logon-fail", question.Skill, question.Difficulty, true, DateTimeOffset.UtcNow,
                question.Prompt, question.Answer, question.Answer, "Built in"));

            Assert.Equal("bank.win-logon-fail", Assert.Single(store.QuestionAnswers()).QuestionId);
            var library = new ExerciseLibrary { Chosen = () => "windows" };
            var skill = Scoring.Skills(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns())
                .Single(s => s.Skill == question.Skill);
            Assert.Equal(1, skill.QuestionsRight);
        }
        finally
        {
            File.Delete(path);
        }
    }
}
