using VeyraLabs.Api;

namespace VeyraLabs.Tests;

public sealed class SourcesTests
{
    [Fact]
    public void Lessons_and_bank_questions_have_the_page_recorded_for_them()
    {
        Assert.StartsWith("https://", Sources.Lesson("cron"));
        Assert.StartsWith("https://", Sources.Question("bank.win-logon-fail"));
        Assert.Equal("", Sources.Question("recall.anything"));
    }
}
