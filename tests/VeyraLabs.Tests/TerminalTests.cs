using Veyra.Labs;
using VeyraLabs.Api;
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

public sealed class TerminalRegistryTests
{
    private sealed class Shell : ITerminalSession
    {
        public bool Disposed;
        public void Write(string data) { }
        public void Resize(int columns, int rows) { }
        public void Dispose() => Disposed = true;
    }

    /// <summary>A VM whose shell is only ready when the test says so.</summary>
    private sealed class Slow(Task<ITerminalSession> ready) : ILab
    {
        public Task<string[]> RunChecksAsync(IReadOnlyList<string> commands, CancellationToken cancel) => throw new NotSupportedException();
        public Task<ITerminalSession> OpenTerminalAsync(int columns, int rows, Action<string> output, Action closed, CancellationToken cancel) => ready;
    }

    [Fact]
    public async Task A_shell_that_opens_after_the_page_has_gone_is_closed()
    {
        var terminals = new TerminalRegistry(null!);
        var ready = new TaskCompletionSource<ITerminalSession>();
        using var gone = new CancellationTokenSource();
        var opening = terminals.OpenAsync("page", new Slow(ready.Task), 80, 24, gone.Token, "vm");

        // The order of a disconnect: the connection is marked gone, then its terminal is closed.
        gone.Cancel();
        terminals.Close("page");
        var shell = new Shell();
        ready.SetResult(shell);
        await opening;

        Assert.False(terminals.InUse("vm"));
        Assert.True(shell.Disposed);
    }
}
