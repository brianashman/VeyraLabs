namespace VeyraLabs.Api.Preferences;

public static class SettingsApi
{
    public static void MapSettings(this IEndpointRouteBuilder api)
    {
        api.MapGet("/settings", (SettingsService settings) => new SettingsValues(settings.Values()));
        // Nothing is changed by these two: they say what would.
        api.MapPost("/settings/preview", (SettingsChangeRequest r, SettingsService settings) => settings.Plan(r.Changes, r.Lenient));
        api.MapPost("/settings/ask", (SettingsAsk r, SettingsAssistant assistant, CancellationToken cancel) => assistant.ProposeAsync(r.Request, cancel));
        api.MapPost("/settings/apply", (SettingsChangeRequest r, SettingsService settings, CancellationToken cancel) =>
            settings.ApplyAsync(r.Changes, r.Confirmed, cancel));
    }
}
