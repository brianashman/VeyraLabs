namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>Runs every check in one trip and takes the outputs apart again, instead of one trip for each.</summary>
public static class BatchedChecks
{
    /// <summary>Each command runs in its own subshell, so one that exits or changes folder does not reach the next.</summary>
    public static string Script(IReadOnlyList<string> commands, string mark) =>
        string.Concat(commands.Select(c => $"(\n{c}\n) </dev/null\nprintf '%s' {mark}\n"));

    public static string[] Split(string output, string mark, int count)
    {
        var parts = output.Split(mark);
        if (parts.Length <= count) throw new LabException("The checks did not all run.");
        return parts[..count];
    }

    public static async Task<string[]> RunAsync(ISshConnection connection, string shell, IReadOnlyList<string> commands, CancellationToken cancel)
    {
        // Random, so nothing a check prints can be taken for the divider.
        var mark = Guid.NewGuid().ToString("N");
        var result = await connection.RunAsync(shell, cancel, Script(commands, mark));
        return Split(result.Output, mark, commands.Count);
    }
}
