using VeyraLabs.Api.Investigations;

namespace VeyraLabs.Api.Soc;

/// <summary>One company's logs in a shift.</summary>
public sealed record ShiftCase(string Id, string ExerciseId);

public sealed record Pin(string Record, string Note);
public sealed record AlertDecision(string Verdict, string Note);
/// <summary>What the learner has gathered about one case: the timeline and the short incident report.</summary>
public sealed record CaseWork(Pin[] Timeline, string Address, string Account, string Host);

/// <summary>A shift's queue and the work on it, kept beside the case files.</summary>
public sealed record Shift(ShiftCase[] Cases, SocAlert[] Alerts, Dictionary<string, AlertDecision> Decisions, Dictionary<string, CaseWork> Work);

public sealed record PinView(Pin Pin, LogEvent Event);
public sealed record CaseSheet(string Id, string Organization, string Domain, string TimeZone, string WindowStart, int Days, int Records,
    string[] Sources, string[] Hosts, PinView[] Timeline, string Address, string Account, string Host);
public sealed record AlertView(string Id, string CaseId, string Title, string Looks, string Severity, string Host, string Time, string Summary,
    AlertSearch Search, int Records, string Verdict, string Note);
public sealed record ShiftView(AlertView[] Alerts, CaseSheet[] Cases);

public sealed record ShiftWork(Dictionary<string, AlertDecision> Decisions, Dictionary<string, CaseWork> Work);
public sealed record SubmitShift(string Explanation);
public sealed record StartShift(int? Seed = null);
public sealed record SocOverview(bool Available, int Difficulty, int EstimatedMinutes, string[] Skills, int Completed, int? BestScore, string? OpenAttemptId);
