namespace VeyraLabs.Api;

/// <summary>A problem with a message that is safe and useful to show the learner.</summary>
public class LabException(string message, int status = 400) : Exception(message)
{
    public int Status { get; } = status;
}
