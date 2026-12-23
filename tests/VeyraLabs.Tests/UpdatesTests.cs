using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class UpdatesTests : IDisposable
{
    private readonly string _data = Path.Combine(Path.GetTempPath(), "veyralabs-updates-" + Guid.NewGuid().ToString("n"));

    private static string Release(string tag, string body = "", string name = "A release", bool draft = false,
        string repository = "vylera/veyra-labs") => $$"""
        {"tag_name":"{{tag}}","name":"{{name}}","draft":{{(draft ? "true" : "false")}},"prerelease":true,"body":"{{body}}",
         "html_url":"https://github.com/{{repository}}/releases/tag/{{tag}}",
         "assets":[{"name":"VeyraLabs-{{tag}}-win-x64.zip","digest":"sha256:{{new string('a', 64)}}",
                    "browser_download_url":"https://github.com/{{repository}}/releases/download/{{tag}}/VeyraLabs-{{tag}}-win-x64.zip"}]}
        """;

    private static NewRelease? Newest(string running, params string[] releases) =>
        Updates.Newest($"[{string.Join(',', releases)}]", Version.Parse(running), "-win-x64.zip");

    [Fact]
    public void Offers_the_highest_newer_release_with_its_checksum()
    {
        var found = Newest("0.3.1", Release("v0.3.1"), Release("v0.4.0"), Release("v0.10.0"), Release("v9.0.0", draft: true), Release("nightly"))!;
        Assert.Equal("0.10.0", found.Version);
        Assert.False(found.Security);
        Assert.Equal(new string('a', 64), found.Sha256);
        Assert.EndsWith("VeyraLabs-v0.10.0-win-x64.zip", found.Download);
        Assert.Null(Newest("0.4.0", Release("v0.4.0"), Release("v0.3.1")));
    }

    [Theory]
    [InlineData("**Security.** A page could be framed.", "A release", true)]
    [InlineData("## Fixes\\r\\n\\r\\n- Security: a page could be framed.", "A release", true)]
    [InlineData("## Security\\r\\n\\r\\nA page could be framed.", "A release", true)]
    [InlineData("", "Veyra Labs 0.3.1: security and bug fixes", true)]
    [InlineData("- Investigations about a cleared\\r\\nSecurity log.", "Security investigations", false)]
    public void A_security_fix_anywhere_above_the_running_version_counts(string body, string name, bool security) =>
        Assert.Equal(security, Newest("0.3.0", Release("v0.3.1", body, name), Release("v0.4.0"))!.Security);

    [Fact]
    public void A_link_outside_the_project_is_never_offered()
    {
        var found = Newest("0.3.0", Release("v0.4.0", repository: "someone/else"))!;
        Assert.Null(found.Download);
        Assert.Equal("https://github.com/vylera/veyra-labs/releases", found.Page);
    }

    [Fact]
    public async Task Nothing_is_asked_without_a_yes_and_then_only_once_a_day()
    {
        var github = new FakeGitHub();
        using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("VEYRALABS_DATA", _data);
            b.ConfigureTestServices(s => s.AddSingleton<HttpMessageHandler>(github));
        });
        var http = app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

        Assert.Null((await http.GetFromJsonAsync<UpdateView>("/api/updates"))!.Automatic);
        Assert.Equal(0, github.Asked);

        // Turning it on looks at once; offline is not an error, and is not retried the same day.
        github.Status = HttpStatusCode.Forbidden;
        (await http.PutAsJsonAsync("/api/updates", new UpdateChoice(true))).EnsureSuccessStatusCode();
        Assert.Null((await http.GetFromJsonAsync<UpdateView>("/api/updates"))!.Newer);
        Assert.Equal(1, github.Asked);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await http.PostAsync("/api/updates/check", null)).StatusCode);

        github.Status = HttpStatusCode.OK;
        var view = await (await http.PostAsync("/api/updates/check", null)).Content.ReadFromJsonAsync<UpdateView>();
        Assert.Equal("99.0.0", view!.Newer!.Version);
        Assert.Equal("99.0.0", (await http.GetFromJsonAsync<UpdateView>("/api/updates"))!.Newer!.Version);
        Assert.Equal(3, github.Asked);
    }

    private sealed class FakeGitHub : HttpMessageHandler
    {
        public int Asked;
        public HttpStatusCode Status = HttpStatusCode.OK;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Asked++;
            Assert.Equal("VeyraLabs", request.Headers.UserAgent.ToString());
            return Task.FromResult(new HttpResponseMessage(Status) { Content = new StringContent($"[{Release("v99.0.0")}]") });
        }
    }

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        if (Directory.Exists(_data)) Directory.Delete(_data, true);
    }
}
