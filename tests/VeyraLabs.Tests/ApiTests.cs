using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class AppFactory : WebApplicationFactory<Program>
{
    public string Data { get; } = Path.Combine(Path.GetTempPath(), "veyralabs-tests-" + Guid.NewGuid().ToString("n"));

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseSetting("VEYRALABS_DATA", Data);

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(Data)) Directory.Delete(Data, true);
    }
}

public sealed class ApiTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public ApiTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<T> Post<T>(string url, object? body = null)
    {
        var response = await _http.PostAsJsonAsync(url, body ?? new { });
        Assert.True(response.IsSuccessStatusCode, $"{url}: {response.StatusCode} {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private Task<AttemptView> Start(string exercise, int seed = 7) => Post<AttemptView>("/api/attempts", new { exerciseId = exercise, seed });

    [Theory]
    [InlineData("/api/attempts", 404)]
    [InlineData("/api/labs", 400)]
    [InlineData("/api/labs/inspect", 200)]
    [InlineData("/api/labs/detect-ip", 400)]
    public async Task A_request_with_nothing_in_it_is_answered_not_crashed(string url, int status) =>
        Assert.Equal(status, (int)(await _http.PostAsJsonAsync(url, new { })).StatusCode);

    /// <summary>Drives the real terminal hub, the same path the browser uses.</summary>
    private async Task<string> Type(string attemptId, params string[] lines)
    {
        await using var connection = new HubConnectionBuilder()
            .WithUrl("http://localhost/hubs/terminal", o =>
            {
                o.HttpMessageHandlerFactory = _ => _app.Server.CreateHandler();
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
            })
            .Build();
        var output = new System.Text.StringBuilder();
        var arrived = new SemaphoreSlim(0);
        connection.On<string>("output", text => { lock (output) output.Append(text); arrived.Release(); });
        await connection.StartAsync();
        await connection.InvokeAsync("Open", attemptId, 100, 30);
        foreach (var line in lines) await connection.InvokeAsync("Input", line + "\r");
        await connection.InvokeAsync("Input", "echo end-of-session\r");
        while (true)
        {
            lock (output) if (output.ToString().Contains("\nend-of-session")) return output.ToString();
            Assert.True(await arrived.WaitAsync(TimeSpan.FromSeconds(10)), "Terminal output stopped before the marker.");
        }
    }

    [Fact]
    public async Task Permission_exercise_is_solved_through_the_terminal()
    {
        var attempt = await Start("inventory-offline");
        var port = System.Text.RegularExpressions.Regex.Match(attempt.Ticket, @"127\.0\.0\.1:(\d+)").Groups[1].Value;

        var before = await Type(attempt.Id, "systemctl status veyra-inventory", "journalctl -u veyra-inventory",
            "cat /etc/veyralab/inventory.conf", $"curl http://127.0.0.1:{port}/health");
        Assert.Contains("PermissionError", before);
        Assert.Contains("cat: /etc/veyralab/inventory.conf: Permission denied", before);
        Assert.Contains("Connection refused", before);

        var after = await Type(attempt.Id, "sudo chgrp veyrasvc /etc/veyralab/inventory.conf", "sudo chmod 640 /etc/veyralab/inventory.conf",
            "sudo systemctl enable --now veyra-inventory", $"curl http://127.0.0.1:{port}/health");
        Assert.Contains("\nok", after);

        var done = await Post<AttemptView>($"/api/attempts/{attempt.Id}/submit",
            new { text = "The service user could not read its config and the unit was disabled." });
        Assert.True(done.Debrief!.Card.Resolved);
        Assert.Equal(100, done.Debrief.Card.Score);
        Assert.All(done.Debrief.Card.Checks, c => Assert.True(c.Passed, c.Label));

        var dashboard = await _http.GetFromJsonAsync<Dashboard>("/api/dashboard");
        Assert.Equal(1, dashboard!.Resolved);
        Assert.True(dashboard.Xp > 0);
        Assert.Contains(dashboard.Skills, s => s.Skill == "linux-permissions" && s.Proficiency is > 0 and < 50);
    }

    [Fact]
    public async Task Name_resolution_exercise_is_solved_with_the_editor()
    {
        var attempt = await Start("inventory-degraded");
        await using var connection = new HubConnectionBuilder()
            .WithUrl("http://localhost/hubs/terminal", o =>
            {
                o.HttpMessageHandlerFactory = _ => _app.Server.CreateHandler();
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
            }).Build();
        await connection.StartAsync();
        await connection.InvokeAsync("Open", attempt.Id, 100, 30);
        await connection.InvokeAsync("Input", "sudo nano /etc/hosts\r");
        // Go to the last line (the stale entry), replace it, save and leave.
        await connection.InvokeAsync("Input", string.Concat(Enumerable.Repeat("\x1b[B", 10)) + "\x1b[F" + new string('\x7f', 60));
        await connection.InvokeAsync("Input", "\r127.0.0.1 db.veyra.internal\x0f\x18");

        var done = await Post<AttemptView>($"/api/attempts/{attempt.Id}/submit", new { text = "/etc/hosts pointed the database name at a stale address." });
        Assert.True(done.Debrief!.Card.Resolved, string.Join(", ", done.Debrief.Card.Checks.Where(c => !c.Passed).Select(c => c.Label)));
    }

    [Fact]
    public async Task Two_fault_exercise_needs_both_fixes()
    {
        var half = await Start("inventory-after-reboot");
        await Type(half.Id, "sudo systemctl enable --now veyra-inventory");
        var partial = await Post<AttemptView>($"/api/attempts/{half.Id}/submit", new { text = "I enabled and started the stopped service." });
        Assert.False(partial.Debrief!.Card.Resolved);

        var full = await Start("inventory-after-reboot");
        await Type(full.Id, "sudo systemctl enable --now veyra-inventory", "sudo sed -i 's/^10\\.66\\.[0-9.]* /127.0.0.1 /' /etc/hosts");
        var done = await Post<AttemptView>($"/api/attempts/{full.Id}/submit", new { text = "Enabled the unit and fixed the stale hosts entry." });
        Assert.True(done.Debrief!.Card.Resolved);
        Assert.Equal(100, done.Debrief.Card.Score);
    }

    [Fact]
    public async Task Shortcuts_that_create_new_problems_cost_points()
    {
        var attempt = await Start("inventory-offline");
        await Type(attempt.Id, "sudo chmod 777 /etc/veyralab/inventory.conf", "sudo systemctl enable --now veyra-inventory");
        var done = await Post<AttemptView>($"/api/attempts/{attempt.Id}/submit", new { text = "I opened the permissions so it could be read." });
        Assert.True(done.Debrief!.Card.Resolved);
        Assert.Equal(85, done.Debrief.Card.Score);
    }

    [Fact]
    public async Task Hints_need_a_hypothesis_and_nothing_leaks_before_submission()
    {
        var attempt = await Start("inventory-offline");
        Assert.Null(attempt.Debrief);
        Assert.Empty(attempt.Hints);

        var early = await _http.PostAsJsonAsync($"/api/attempts/{attempt.Id}/hints", new { });
        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        var tooShort = await _http.PostAsJsonAsync($"/api/attempts/{attempt.Id}/hypothesis", new { text = "broken" });
        Assert.Equal(HttpStatusCode.BadRequest, tooShort.StatusCode);

        await Post<AttemptView>($"/api/attempts/{attempt.Id}/hypothesis", new { text = "I think the service crashed because of the maintenance." });
        var hinted = await Post<AttemptView>($"/api/attempts/{attempt.Id}/hints");
        Assert.Equal(1, Assert.Single(hinted.Hints).Level);

        var unsolved = await Post<AttemptView>($"/api/attempts/{attempt.Id}/submit", new { text = "I could not work out what was wrong." });
        Assert.False(unsolved.Debrief!.Card.Resolved);
        Assert.InRange(unsolved.Debrief.Card.Score, 0, 40);
        Assert.Equal(0, unsolved.Debrief.Card.Xp);
    }

    [Theory]
    [InlineData("http://evil.example", "localhost")]
    [InlineData(null, "evil.example")]
    public async Task Other_origins_and_hosts_are_refused(string? origin, string host)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/exercises");
        request.Headers.Host = host;
        if (origin is not null) request.Headers.Add("Origin", origin);
        Assert.Equal(HttpStatusCode.Forbidden, (await _http.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task No_other_page_may_frame_the_app()
    {
        var response = await _http.GetAsync("/api/exercises");
        Assert.Equal("DENY", Assert.Single(response.Headers.GetValues("X-Frame-Options")));
        Assert.Equal("frame-ancestors 'none'", Assert.Single(response.Headers.GetValues("Content-Security-Policy")));
    }

    [Fact]
    public async Task Exercise_list_does_not_reveal_causes()
    {
        var json = await _http.GetStringAsync("/api/exercises");
        Assert.DoesNotContain("rootCause", json);
        Assert.DoesNotContain("hints", json);
        Assert.DoesNotContain("takeaways", json);
        // Skills are listed per kind of problem, so two problems of a kind with different faults show the same ones.
        var list = (await _http.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises"))!;
        Assert.Equal(list.Single(e => e.Id == "inventory-offline").Skills, list.Single(e => e.Id == "inventory-degraded").Skills);
    }
}
