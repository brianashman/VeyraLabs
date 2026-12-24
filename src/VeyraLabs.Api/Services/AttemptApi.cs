using VeyraLabs.Api.Ai;
using static VeyraLabs.Api.Streaming;

namespace VeyraLabs.Api.Services;

/// <summary>Addresses for working on a problem.</summary>
public static class AttemptApi
{
    public static void MapAttempts(this RouteGroupBuilder api)
    {
        api.MapGet("/attempts", (AttemptService attempts) => attempts.History());
        api.MapGet("/attempts/{id}", (string id, AttemptService attempts) => attempts.Get(id));
        api.MapPost("/attempts", (StartRequest r, AttemptService attempts) => attempts.StartAsync(r.ExerciseId, r.LabId, r.Seed, r.Confirmed));
        api.MapGet("/attempts/{id}/health", (string id, AttemptService attempts) => attempts.HealthAsync(id));
        api.MapPost("/attempts/{id}/power", (string id, PowerRequest r, AttemptService attempts) => attempts.PowerAsync(id, r.On));
        api.MapPost("/attempts/{id}/leave", (string id, AttemptService attempts) => attempts.LeaveAsync(id));
        api.MapGet("/attempts/{id}/look/{view}", (string id, string view, string unit, AttemptService attempts) => attempts.LookAsync(id, view, unit));
        api.MapPost("/attempts/{id}/hypothesis", (string id, TextRequest r, AttemptService attempts) => attempts.SetHypothesis(id, r.Text));
        api.MapPost("/attempts/{id}/check", (string id, AttemptService attempts) => attempts.CheckProgressAsync(id));
        api.MapPost("/attempts/{id}/hints", (string id, AttemptService attempts) => attempts.RequestHint(id));
        api.MapPost("/attempts/{id}/submit", (string id, TextRequest r, AttemptService attempts) => attempts.SubmitAsync(id, r.Text));
        api.MapPost("/attempts/{id}/abandon", (string id, AttemptService attempts) => attempts.AbandonAsync(id));
        api.MapPost("/attempts/{id}/reset", (string id, ConfirmRequest r, AttemptService attempts) => attempts.ResetAsync(id, r.Confirmed));
        api.MapPost("/attempts/{id}/restore", (string id, ConfirmRequest r, AttemptService attempts) => attempts.RestoreAsync(id, r.Confirmed));

        api.MapPost("/attempts/{id}/save", (string id, ConfirmRequest r, AttemptService attempts) => attempts.SaveProgressAsync(id, r.Confirmed));
        api.MapPost("/attempts/{id}/resume", (string id, ConfirmRequest r, AttemptService attempts) => attempts.ResumeAsync(id, r.Confirmed));
        api.MapPost("/attempts/{id}/delete-save", (string id, ConfirmRequest r, AttemptService attempts) => attempts.DeleteSaveAsync(id, r.Confirmed));
        api.MapPost("/labs/{id}/restore", async (string id, ConfirmRequest r, AttemptService attempts) =>
        {
            await attempts.RestoreLabAsync(id, r.Confirmed);
            return Results.NoContent();
        });

        api.MapPost("/attempts/{id}/review", (string id, Tutor tutor, CancellationToken cancel) => tutor.ReviewAsync(id, cancel));
        api.MapGet("/attempts/{id}/people", (string id, People people) => people.List(id));
        api.MapPost("/attempts/{id}/people", (string id, AskPerson r, People people, CancellationToken cancel) => people.AskAsync(id, r, cancel));
        api.MapGet("/attempts/{id}/walk", (string id, Walkthroughs walks) => walks.Get(id));
        api.MapPost("/attempts/{id}/walk", (string id, Walkthroughs walks) => walks.Start(id));
        api.MapPost("/attempts/{id}/walk/run", (string id, WalkRequest r, Walkthroughs walks, CancellationToken cancel) => walks.RunAsync(id, r.Step, cancel));
        api.MapPost("/attempts/{id}/walk/say", (string id, WalkRequest r, Walkthroughs walks, CancellationToken cancel) => walks.SayAsync(id, r.Step, r.After, cancel));
        api.MapPost("/attempts/{id}/walk/ask", (string id, WalkRequest r, Walkthroughs walks, HttpContext context) =>
            StreamText(context, walks.AskAsync(id, r.Step, r.Text, context.RequestAborted)));
        api.MapPost("/attempts/{id}/chat", (string id, TextRequest r, Tutor tutor, HttpContext context) =>
            StreamText(context, tutor.ChatAsync(id, r.Text, context.RequestAborted)));
    }
}
