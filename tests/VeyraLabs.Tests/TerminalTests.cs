using Veyra.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class TerminalTests
{
    private sealed class Typed : ITerminalSession
    {
        public string Text = "";
        public void Write(string data) => Text += data;
        public void Resize(int columns, int rows) { }
        public void Dispose() { }
    }

    [Fact]
    public void What_is_typed_before_the_box_shell_is_there_reaches_it_afterwards()
    {
        var shell = new Typed();
        var held = new HeldInput(_ => { });
        held.Attach(shell, TimeSpan.FromMinutes(5));
        held.Write("ls\r");
        held.Output("vm$ clear; exec sudo ... printf \\033]777;veyra-ready\\007\r\n");
        Assert.Equal("", shell.Text);

        held.Output(HeldInput.Ready[..5]);
        held.Output(HeldInput.Ready[5..] + "box$ ");
        Assert.Equal("ls\r", shell.Text);
        held.Write("id\r");
        Assert.Equal("ls\rid\r", shell.Text);
    }
}
