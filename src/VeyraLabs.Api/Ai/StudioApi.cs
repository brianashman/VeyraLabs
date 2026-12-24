using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Ai;

/// <summary>Addresses for making your own problems.</summary>
public static class StudioApi
{
    public static void MapStudio(this RouteGroupBuilder api)
    {
        api.MapGet("/studio/faults", () => FaultCatalog.All.Select(f => new FaultInfo(f.Id, f.Label, f.Category, f.Family)).ToArray());
        api.MapGet("/studio/sessions", (Store store) => store.ChatSessions().ToArray());
        api.MapPost("/studio/sessions", (Studio studio) => studio.Create());
        api.MapGet("/studio/sessions/{id}", (string id, Studio studio) => studio.Get(id));
        api.MapDelete("/studio/sessions/{id}", (string id, Store store) =>
        {
            store.DeleteChatSession(id);
            return Results.NoContent();
        });
        api.MapPut("/studio/sessions/{id}", (string id, RenameRequest r, Studio studio) => studio.Rename(id, r.Title));
        api.MapDelete("/studio/sessions", (Store store) =>
        {
            store.DeleteChatSessions();
            return Results.NoContent();
        });
        api.MapPost("/studio/sessions/{id}/messages", (string id, StudioRequest r, Studio studio, CancellationToken cancel) => studio.SendAsync(id, r, cancel));
        api.MapPost("/studio/sessions/{id}/messages/{seq:long}/publish", (string id, long seq, Studio studio) => studio.PublishAsync(id, seq));
        api.MapDelete("/exercises/{id}", (string id, Studio studio) =>
        {
            studio.Remove(id);
            return Results.NoContent();
        });
        api.MapGet("/exercises/removed", (Studio studio) => studio.Removed());
        api.MapPost("/exercises/{id}/restore", (string id, Studio studio) =>
        {
            studio.Restore(id);
            return Results.NoContent();
        });
        api.MapPost("/exercises", async (NewProblem r, Studio studio) =>
        {
            await studio.Add(r);
            return Results.NoContent();
        });
    }
}
