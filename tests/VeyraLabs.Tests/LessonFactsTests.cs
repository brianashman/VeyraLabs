using VeyraLabs.Api.Ai;
using Xunit;

namespace VeyraLabs.Tests;

public class LessonFactsTests
{
    [Theory]
    [InlineData("How do I see which address a service is listening on?", "ss -ltnp")]
    [InlineData("On an nftables firewall with policy drop, how do I let one port in and keep it after a restart?", "/etc/nftables.conf")]
    [InlineData("curl hangs and then times out instead of being refused. What does that tell me?", "firewall")]
    [InlineData("I added a correct line to /etc/hosts but the name still does not resolve to it. Why?", "nsswitch")]
    public void A_question_brings_the_lesson_text_that_answers_it(string question, string fact) =>
        Assert.Contains(LessonFacts.For(question), r => r.Text.Contains(fact, StringComparison.OrdinalIgnoreCase));

    [Fact]
    public void Small_talk_brings_nothing() => Assert.Empty(LessonFacts.For("hello, how are you today?"));
}
