namespace VeyraLabs.Api.Labs;

/// <summary>A live interactive shell. Output is delivered to the callback given when it was opened.</summary>
public interface ITerminalSession : IDisposable
{
    void Write(string data);
    void Resize(int columns, int rows);
}

/// <summary>One prepared exercise environment, simulated or a real VM.</summary>
public interface ILab
{
    /// <summary>Runs a catalog check command and returns its standard output.</summary>
    Task<string> RunCheckAsync(string command, CancellationToken cancel);
    Task<ITerminalSession> OpenTerminalAsync(int columns, int rows, Action<string> output, Action closed, CancellationToken cancel);
}
