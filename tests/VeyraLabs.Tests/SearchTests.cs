using System.Net.Http.Json;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class SearchTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public SearchTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<ProblemSearchResult> Search(string query, bool useAi = false)
    {
        var response = await _http.PostAsJsonAsync("/api/problems/search", new { query, useAi });
        return (await response.Content.ReadFromJsonAsync<ProblemSearchResult>())!;
    }

    [Fact]
    public async Task The_catalogue_carries_no_answers_and_covers_every_kind()
    {
        var json = await _http.GetStringAsync("/api/problems");
        Assert.DoesNotContain("rootCause", json);
        Assert.DoesNotContain("hints", json);
        Assert.DoesNotContain("setgid", json);
        var all = (await _http.GetFromJsonAsync<ProblemEntry[]>("/api/problems"))!;
        Assert.Contains(all, p => p.Investigation);
        Assert.Contains(all, p => p.Tools.Contains("usermod"));
    }

    [Fact]
    public async Task Words_find_problems_and_a_deleted_one_is_not_found()
    {
        var found = await Search("show me the backup problems");
        Assert.Equal(new VeyraLabs.Api.Exercises.ExerciseLibrary().All.Count(d => d.Id.StartsWith("backup-")),
            found.Ids.Count(id => id.StartsWith("backup-")));
        Assert.False(found.Ai);

        await _http.DeleteAsync("/api/exercises/backup-failing");
        Assert.DoesNotContain("backup-failing", (await Search("backup")).Ids);
    }

    [Fact]
    public async Task Without_a_model_server_an_ai_search_matches_words_and_says_so()
    {
        await _http.PutAsJsonAsync("/api/ai/settings", new { endpoint = "http://localhost:9/v1", model = "", temperature = 0.2, maxTokens = 500, timeoutSeconds = 10 });
        var found = await Search("shared folder team", useAi: true);
        Assert.False(found.Ai);
        Assert.NotEmpty(found.Ids);
        Assert.Contains("Matched words only", found.Note);
    }
}
