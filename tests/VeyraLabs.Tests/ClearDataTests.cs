using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Tests;

public sealed class ClearDataTests
{
    private static string Write(AppFactory app, params string[] path)
    {
        var file = Path.Combine([app.Data, .. path]);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllText(file, "x");
        return file;
    }

    private static Task<HttpResponseMessage> Clear(HttpClient client, string phrase, params string[] parts) =>
        client.PostAsJsonAsync("/api/data/clear", new { phrase, parts });

    private static async Task<DataSummary> Summary(HttpClient client) => (await client.GetFromJsonAsync<DataSummary>("/api/data"))!;

    [Fact]
    public async Task Clearing_needs_the_phrase_and_deletes_only_what_was_chosen_and_the_app_wrote()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        var caseFile = Write(app, "investigations", new string('a', 32) + ".json");
        var notMine = Write(app, "investigations", "my-notes.json");
        var other = Write(app, "holiday.txt");
        var image = Write(app, "images", "ubuntu-26.04-server-cloudimg-amd64.ova");
        var key = Write(app, "ssh", "veyralabs_ed25519");
        await client.PostAsync("/api/studio/sessions", null);

        Assert.Equal(HttpStatusCode.BadRequest, (await Clear(client, "yes", "image")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Clear(client, DataCleaner.Phrase)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Clear(client, DataCleaner.Phrase, "holiday.txt")).StatusCode);
        Assert.True(File.Exists(caseFile) && File.Exists(image));

        Assert.Equal(HttpStatusCode.OK, (await Clear(client, DataCleaner.Phrase, "image", "investigations")).StatusCode);

        Assert.False(File.Exists(caseFile));
        Assert.False(File.Exists(image));
        Assert.True(File.Exists(key) && File.Exists(notMine) && File.Exists(other));
        Assert.NotEqual("[]", await client.GetStringAsync("/api/studio/sessions"));
    }

    [Fact]
    public async Task Deleting_history_leaves_no_row_about_an_attempt_behind()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        await client.PutAsJsonAsync("/api/preferences", new { writing = "optional" });
        Assert.True((await client.PostAsJsonAsync("/api/attempts", new { exerciseId = "inventory-offline" })).IsSuccessStatusCode);
        var store = app.Services.GetRequiredService<Store>();
        Assert.Equal(1, store.Measure("writing_optional").Rows);

        Assert.Equal(HttpStatusCode.OK, (await Clear(client, DataCleaner.Phrase, "problems")).StatusCode);

        Assert.Equal(0, store.Measure("writing_optional").Rows);
    }

    [Fact]
    public async Task Deleting_the_3D_places_forgets_the_office_servers()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        var store = app.Services.GetRequiredService<Store>();
        store.SaveRack("web-01", new() { Off = true });

        Assert.Equal(HttpStatusCode.OK, (await Clear(client, DataCleaner.Phrase, "places")).StatusCode);

        Assert.Null(store.FindRack("web-01"));
    }

    [Fact]
    public async Task Each_kind_of_history_goes_without_the_others()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        foreach (var exercise in new[] { "inventory-offline", "project-team-folder" })
            Assert.True((await client.PostAsJsonAsync("/api/attempts", new { exerciseId = exercise })).IsSuccessStatusCode);
        await client.PostAsync("/api/studio/sessions", null);
        int Attempts(DataSummary s, string id) => int.Parse(s.Parts.Single(p => p.Id == id).Items.Split(' ')[0]);

        var before = await Summary(client);
        Assert.Equal((1, 1), (Attempts(before, "problems"), Attempts(before, "projects")));
        Assert.True(before.Parts.Single(p => p.Id == "problems").Bytes > 0);

        Assert.Equal(HttpStatusCode.OK, (await Clear(client, DataCleaner.Phrase, "problems")).StatusCode);

        var after = await Summary(client);
        Assert.Equal((0, 1), (Attempts(after, "problems"), Attempts(after, "projects")));
        Assert.False(after.Parts.Single(p => p.Id == "create").Empty);

        Assert.Equal(HttpStatusCode.OK, (await Clear(client, DataCleaner.Phrase, [.. after.Parts.Select(p => p.Id)])).StatusCode);
        Assert.All((await Summary(client)).Parts.Where(p => p.Id != "activity"), p => Assert.True(p.Empty, p.Id));
    }
}
