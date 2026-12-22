using System.Net;

namespace VeyraLabs.Tests;

public sealed class ServerCheckTests
{
    [Fact]
    public async Task An_unknown_api_route_is_a_json_error_and_not_the_app_page()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();

        var missing = await client.GetAsync("/api/no/such/route");

        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("application/json", missing.Content.Headers.ContentType?.MediaType);
        Assert.Contains("startedAt", await client.GetStringAsync("/api/server"));
    }
}
