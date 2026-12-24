using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace VeyraLabs.Tests;

public sealed class PreferencesTests : IDisposable
{
    private readonly string _data = Path.Combine(Path.GetTempPath(), "veyralabs-prefs-" + Guid.NewGuid().ToString("n"));

    private WebApplicationFactory<Program> App() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b => b.UseSetting("VEYRALABS_DATA", _data));

    [Fact]
    public async Task Preferences_survive_a_restart_and_only_objects_are_kept()
    {
        using (var app = App())
        {
            var http = app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
            Assert.Equal("{}", await http.GetStringAsync("/api/preferences"));
            (await http.PutAsJsonAsync("/api/preferences", new { theme = "midnight" })).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.BadRequest, (await http.PutAsJsonAsync("/api/preferences", new[] { 1 })).StatusCode);
        }
        using var again = App();
        var reopened = again.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
        Assert.Contains("midnight", await reopened.GetStringAsync("/api/preferences"));
    }

    [Fact]
    public async Task A_patch_changes_only_the_keys_it_names()
    {
        using var app = App();
        var http = app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
        (await http.PutAsJsonAsync("/api/preferences", new { theme = "paper", fieldOfView = 90 })).EnsureSuccessStatusCode();
        (await http.PatchAsJsonAsync("/api/preferences", new { theme = "midnight" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await http.PatchAsJsonAsync("/api/preferences", new[] { 1 })).StatusCode);
        var saved = await http.GetStringAsync("/api/preferences");
        Assert.Contains("\"theme\":\"midnight\"", saved);
        Assert.Contains("\"fieldOfView\":90", saved);
    }

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        if (Directory.Exists(_data)) Directory.Delete(_data, true);
    }
}
