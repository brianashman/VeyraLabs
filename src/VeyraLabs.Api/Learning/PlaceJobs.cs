using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Learning;

/// <summary>
/// A job in a 3D place that is done by hand, so it has no attempt of its own. It counts toward skills like a problem of
/// the same difficulty. Its id is the one in the web's places list. A null system counts under every system.
/// </summary>
public sealed record PlaceJob(string Id, int Difficulty, string[] Skills, string? Os = null);

public static class PlaceJobs
{
    public static readonly PlaceJob[] All =
    [
        new("warehouse-outage", 2, ["networking"]),
        new("warehouse-bench", 2, ["networking"]),
        new("warehouse-ups", 2, ["networking"]),
        new("secops-access", 2, ["authentication", "incident-response"]),
        new("secops-bay-box", 2, ["log-analysis", "incident-response"]),
        new("new-starter", 2, ["windows-accounts", "windows-permissions"], OperatingSystems.Windows),
        new("hall-drive", 2, ["hardware"], OperatingSystems.Linux),
        new("hall-power", 2, ["hardware"], OperatingSystems.Linux),
        new("hall-shift", 3, ["hardware", "incident-response"], OperatingSystems.Linux),
    ];

    // A room job that is also a problem or an investigation earns that one's points, so the two never add up twice.
    private static readonly Dictionary<string, string> SameWork = new()
    {
        ["win-share-cannot-save"] = "win-share-cannot-save",
        ["win-account-blocked"] = "win-account-blocked",
        ["secops-beacon"] = "veyra.the-whole-break-in",
    };

    /// <summary>A solved job is kept with the lesson results, under this prefix.</summary>
    public const string Prefix = "job.";

    /// <summary>What a solved job earns points under, or null for one that is scored some other way.</summary>
    public static string? Counts(string job) => SameWork.GetValueOrDefault(job) ?? (All.Any(j => j.Id == job) ? Prefix + job : null);

    public static void MapPlaceJobs(this IEndpointRouteBuilder api) => api.MapPost("/places/jobs/{job}", (string job, Store store) =>
    {
        Solved(store, job);
        return Results.NoContent();
    });

    /// <summary>Records a solved job once. Other ids are ignored.</summary>
    public static void Solved(Store store, string job)
    {
        if (Counts(job) is not null && !store.LessonRuns().Any(r => r.LessonId == Prefix + job))
            store.AddLessonRun(new(Prefix + job, 1, 1, DateTimeOffset.UtcNow));
    }
}
