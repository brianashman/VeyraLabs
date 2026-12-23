namespace VeyraLabs.Api.Drills;

/// <summary>One value to work out. <c>Kind</c> is "text", "number", "ipv4" or "choice" (which needs Choices).</summary>
public sealed record DrillField(string Label, string Answer, string Kind = "text", string[]? Choices = null);

/// <summary>A generated exercise. <c>Output</c> is command output to read, shown in monospace, or empty.</summary>
public sealed record Drill(string Prompt, string Output, DrillField[] Fields, string Explanation);

/// <summary>One kind of drill. The same seed always gives the same drill, so grading needs nothing stored.</summary>
public sealed record DrillKind(string Id, string Topic, string Title, Func<Random, Drill> Make);
