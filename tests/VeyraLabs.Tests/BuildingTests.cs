using System.Net.Http.Json;
using System.Text.Json;
using VeyraLabs.Api;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class BuildingTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public BuildingTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<Dictionary<string, JsonElement[]>> Floors() =>
        (await _http.GetFromJsonAsync<JsonElement>("/api/building")).GetProperty("floors").EnumerateArray()
            .ToDictionary(f => f.GetProperty("id").GetString()!, f => f.GetProperty("items").EnumerateArray().ToArray());

    [Fact]
    public async Task Every_system_and_kind_of_content_has_its_floor()
    {
        var floors = await Floors();
        foreach (var id in (string[])["lessons", "questions", "problems-linux", "problems-windows", "problems-rocky", "projects", "cases"])
            Assert.NotEmpty(floors[id]);
        Assert.All(floors.Values.SelectMany(items => items), item => Assert.Equal("new", item.GetProperty("state").GetString()));
    }

    [Fact]
    public async Task A_problem_that_was_started_is_in_progress_and_leads_back_to_it()
    {
        var first = (await Floors())["problems-linux"][0];
        var id = Uri.UnescapeDataString(first.GetProperty("to").GetString()!.Split("start=")[1]);
        var response = await _http.PostAsJsonAsync("/api/attempts", new { exerciseId = id, seed = 7 });
        var attempt = (await response.Content.ReadFromJsonAsync<AttemptView>())!;

        var after = (await Floors())["problems-linux"][0];
        Assert.Equal("begun", after.GetProperty("state").GetString());
        Assert.Equal($"/attempts/{attempt.Id}", after.GetProperty("to").GetString());
    }
}
