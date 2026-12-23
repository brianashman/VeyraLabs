namespace VeyraLabs.Api.Investigations;

public static class InvestigationApi
{
    public static void AddInvestigations(this IServiceCollection services, string dataDirectory)
    {
        services.AddSingleton(_ => new CaseStore(Path.Combine(dataDirectory, "investigations")));
        services.AddSingleton<IInvestigationSource, VeyraAdapter>();
        services.AddSingleton<InvestigationService>();
        services.AddSingleton<Soc.SocService>();
        services.AddSingleton<Soc.SocAssistant>();
        services.AddSingleton(p => new Soc.TuningService(dataDirectory, p.GetRequiredService<IInvestigationSource>()));
    }

    public static void MapInvestigations(this RouteGroupBuilder api)
    {
        api.MapGet("/soc/tuning", (Soc.TuningService s) => s.List());
        api.MapPost("/soc/tuning/{id}/run", (string id, Soc.RunTuning r, Soc.TuningService s) => s.Run(id, r));
        api.MapGet("/attempts/{id}/attack-path", (string id, Data.Store store, CaseStore cases) => AttackPaths.For(store, cases, id));
        api.MapPost("/attempts/{id}/board", (string id, CheckBoard r, Data.Store store, CaseStore cases) => AttackPaths.Board(store, cases, id, r.Pins ?? []));
        api.MapGet("/investigations", (InvestigationService s) => s.List());
        api.MapPost("/investigations", (StartInvestigation r, InvestigationService s) => s.StartAsync(r.Id, r.Seed));
        api.MapGet("/investigations/{id}", (string id, InvestigationService s) => s.Case(id));
        api.MapGet("/investigations/{id}/logs", (string id, string? source, string? host, int? eventId, string? text, string? groupBy, int? offset,
            InvestigationService s) => s.Query(id, new(source, host, eventId, text, groupBy, offset ?? 0)));
        api.MapPost("/investigations/{id}/hints", (string id, QuestionRequest r, InvestigationService s) => s.RequestHint(id, r.QuestionId));
        api.MapPost("/investigations/{id}/submit", (string id, SubmitInvestigation r, InvestigationService s) => s.SubmitAsync(id, r));
    }
}
