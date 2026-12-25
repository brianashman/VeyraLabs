namespace VeyraLabs.Api;

/// <summary>A problem with a message that is safe and useful to show the learner.</summary>
public class LabException(string message, int status = 400) : Exception(message)
{
    public int Status { get; } = status;

    /// <summary>
    /// What another program said when it failed, as one short sentence to add to a message.
    /// Nothing is added when it is long or could hold a file path.
    /// </summary>
    public static string Said(string who, string detail)
    {
        var line = detail.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault() ?? "";
        if (line.StartsWith("Error: ", StringComparison.Ordinal)) line = line[7..];
        if (line.Length is 0 or > 160 || line.Contains('/') || line.Contains('\\')) return "";
        return $" {who} said: {line.TrimEnd('.')}.";
    }
}
