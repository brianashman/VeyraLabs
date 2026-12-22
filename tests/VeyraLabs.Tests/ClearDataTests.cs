using System.Net;
using System.Net.Http.Json;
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

    [Fact]
    public async Task Clearing_needs_the_phrase_and_deletes_only_what_the_app_wrote()
    {
        using var app = new AppFactory();
        var client = app.CreateClient();
        var caseFile = Write(app, "investigations", new string('a', 32) + ".json");
        var notMine = Write(app, "investigations", "my-notes.json");
        var other = Write(app, "holiday.txt");
        var image = Write(app, "images", "ubuntu-26.04-server-cloudimg-amd64.ova");
        var key = Write(app, "ssh", "veyralabs_ed25519");
        await client.PostAsync("/api/studio/sessions", null);

        var refused = await client.PostAsJsonAsync("/api/data/clear", new { phrase = "yes", image = true, key = true });
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.True(File.Exists(caseFile) && File.Exists(image));

        var cleared = await client.PostAsJsonAsync("/api/data/clear", new { phrase = DataCleaner.Phrase, image = true, key = false });
        Assert.Equal(HttpStatusCode.OK, cleared.StatusCode);

        Assert.False(File.Exists(caseFile));
        Assert.False(File.Exists(image));
        Assert.True(File.Exists(key), "The SSH key stays unless asked for.");
        Assert.True(File.Exists(notMine) && File.Exists(other));
        Assert.Equal("[]", await client.GetStringAsync("/api/studio/sessions"));
    }
}
