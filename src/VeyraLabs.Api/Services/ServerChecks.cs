namespace VeyraLabs.Api.Services;

/// <summary>
/// The pages can be rebuilt while an older server is still running. These let a page notice that, and stop an
/// unknown API route from answering with the app's own page.
/// </summary>
public static class ServerChecks
{
    public static void MapServerChecks(this WebApplication app)
    {
        var started = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        app.MapGet("/api/server", () => Results.Content($$"""{"startedAt":{{started}}}""", "application/json"));
        app.MapFallback("/api/{**path}", () => Results.Content(
            """{"error":"This Veyra Labs server does not have that. If Veyra Labs was just updated, restart it: press Ctrl+C in its window, then run .\\start.ps1."}""",
            "application/json", statusCode: StatusCodes.Status404NotFound));
    }
}
