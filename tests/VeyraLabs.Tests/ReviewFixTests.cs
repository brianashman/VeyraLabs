using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class ReviewFixTests
{
    [Fact]
    public async Task A_shift_save_with_empty_entries_is_accepted()
    {
        using var app = new AppFactory();
        var client = app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
        var started = await client.PostAsJsonAsync("/api/soc/shifts", new { seed = 7 });
        var attempt = (await started.Content.ReadFromJsonAsync<AttemptView>())!;
        var shift = app.Services.GetRequiredService<CaseStore>().FindShift(attempt.Id)!;
        var work = new
        {
            decisions = new Dictionary<string, object?> { [shift.Alerts[0].Id] = null },
            work = new Dictionary<string, object?> { [shift.Cases[0].Id] = new { timeline = new object?[] { null } } },
        };

        var saved = await client.PutAsJsonAsync($"/api/soc/shifts/{attempt.Id}", work);

        Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task A_half_written_case_file_is_cleared_with_the_rest()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        var folder = Directory.CreateDirectory(Path.Combine(app.Data, "investigations")).FullName;
        var half = Path.Combine(folder, new string('b', 32) + ".logs.json.gz.tmp");
        await File.WriteAllTextAsync(half, "x");

        var cleared = await client.PostAsJsonAsync("/api/data/clear", new { phrase = DataCleaner.Phrase, parts = new[] { "investigations" } });

        Assert.True(cleared.IsSuccessStatusCode, await cleared.Content.ReadAsStringAsync());
        Assert.False(File.Exists(half));
    }
}
