namespace VeyraLabs.Api.Investigations;

public static class InvestigationApi
{
    public static void AddInvestigations(this IServiceCollection services, string dataDirectory)
    {
        services.AddSingleton(_ => new CaseStore(Path.Combine(dataDirectory, "investigations")));
#if VEYRA
        services.AddSingleton<IInvestigationSource, VeyraAdapter>();
#else
        services.AddSingleton<IInvestigationSource, NoInvestigationSource>();
#endif
        services.AddSingleton<InvestigationService>();
    }

    public static void MapInvestigations(this RouteGroupBuilder api)
    {
        api.MapGet("/investigations", (InvestigationService s) => s.List());
        api.MapPost("/investigations", (StartInvestigation r, InvestigationService s) => s.StartAsync(r.Id, r.Seed));
        api.MapGet("/investigations/{id}", (string id, InvestigationService s) => s.Case(id));
        api.MapGet("/investigations/{id}/logs", (string id, string? source, string? host, int? eventId, string? text, string? groupBy, int? offset,
            InvestigationService s) => s.Query(id, new(source, host, eventId, text, groupBy, offset ?? 0)));
        api.MapPost("/investigations/{id}/hints", (string id, QuestionRequest r, InvestigationService s) => s.RequestHint(id, r.QuestionId));
        api.MapPost("/investigations/{id}/submit", (string id, SubmitInvestigation r, InvestigationService s) => s.SubmitAsync(id, r));
    }
}
