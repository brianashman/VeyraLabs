using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Services;

/// <summary>A release newer than some version: where to get it for this computer, and whether getting there fixes
/// anything about security.</summary>
public sealed record NewRelease(string Version, bool Security, string Page, string? Download, string? File, string? Sha256);

/// <summary>What is remembered. Automatic is null until the person has answered.</summary>
public sealed record UpdateState(bool? Automatic = null, DateTimeOffset? TriedAt = null, DateTimeOffset? CheckedAt = null,
    NewRelease? Newer = null);

public sealed record UpdateView(string Current, bool? Automatic, DateTimeOffset? CheckedAt, NewRelease? Newer);
public sealed record UpdateChoice(bool Automatic);

[JsonSerializable(typeof(UpdateState))]
[JsonSerializable(typeof(UpdateView))]
[JsonSerializable(typeof(UpdateChoice))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
public sealed partial class UpdateJson : JsonSerializerContext;

/// <summary>
/// Asks GitHub whether a newer release exists. It only reads a public list and sends nothing about this computer or the
/// person, and it never downloads or installs anything.
/// </summary>
public sealed partial class Updates(Store store, HttpMessageHandler handler, ILogger<Updates> log)
{
    private const string Repository = "https://github.com/vylera/veyra-labs/";
    private const string Releases = "https://api.github.com/repos/vylera/veyra-labs/releases?per_page=30";
    private static readonly TimeSpan Between = TimeSpan.FromDays(1);
    private static readonly Version Running = Three(typeof(Updates).Assembly.GetName().Version!);
    private readonly SemaphoreSlim _one = new(1, 1);

    public static UpdateView Here() => new(Running.ToString(), null, null, null);

    /// <summary>What the pages show when they open. Looks first only if the person asked for that and a day has
    /// passed, and says nothing when it cannot.</summary>
    public async Task<UpdateView> OpenAsync(CancellationToken cancel)
    {
        await _one.WaitAsync(cancel);
        try
        {
            var state = store.UpdateState();
            if (state.Automatic == true && (state.TriedAt is not { } tried || DateTimeOffset.UtcNow - tried >= Between))
            {
                try { state = await LookAsync(state, cancel); }
                catch (LabException e) { log.LogDebug("The update check failed: {Reason}", e.Message); }
            }
            return View(store.UpdateState());
        }
        finally { _one.Release(); }
    }

    /// <summary>"Check now": looks whatever the choice and the time, and says why if it cannot.</summary>
    public async Task<UpdateView> CheckAsync(CancellationToken cancel)
    {
        await _one.WaitAsync(cancel);
        try { return View(await LookAsync(store.UpdateState(), cancel)); }
        finally { _one.Release(); }
    }

    public async Task<UpdateView> ChooseAsync(bool automatic, CancellationToken cancel)
    {
        await _one.WaitAsync(cancel);
        try { store.SaveUpdateState(store.UpdateState() with { Automatic = automatic }); }
        finally { _one.Release(); }
        return await OpenAsync(cancel);
    }

    private static UpdateView View(UpdateState state) => new(Running.ToString(), state.Automatic, state.CheckedAt,
        // What was found before an update is no longer news after it.
        state.Newer is { } found && Version.TryParse(found.Version, out var version) && version > Running ? found : null);

    private async Task<UpdateState> LookAsync(UpdateState state, CancellationToken cancel)
    {
        // The attempt counts, so a computer that is offline is not asked again on every page.
        state = state with { TriedAt = DateTimeOffset.UtcNow };
        store.SaveUpdateState(state);
        state = state with { CheckedAt = state.TriedAt, Newer = Newest(await ReadAsync(cancel), Running, OperatingSystem.IsWindows() ? "-win-x64.zip" : OperatingSystem.IsLinux() ? "-linux-x64.tar.gz" : null) };
        store.SaveUpdateState(state);
        return state;
    }

    private async Task<string> ReadAsync(CancellationToken cancel)
    {
        using var client = new HttpClient(handler, disposeHandler: false) { Timeout = TimeSpan.FromSeconds(10), MaxResponseContentBufferSize = 4 * 1024 * 1024 };
        using var request = new HttpRequestMessage(HttpMethod.Get, Releases);
        // GitHub refuses a request with no user agent. The name carries no version and nothing about the computer.
        request.Headers.UserAgent.ParseAdd("VeyraLabs");
        request.Headers.Accept.ParseAdd("application/vnd.github+json");
        try
        {
            using var response = await client.SendAsync(request, cancel);
            if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
                throw new LabException("GitHub is limiting requests from your network. Try again later.", 503);
            if (!response.IsSuccessStatusCode)
                throw new LabException($"GitHub could not be asked ({(int)response.StatusCode}). Try again later.", 503);
            return await response.Content.ReadAsStringAsync(cancel);
        }
        catch (Exception e) when (e is HttpRequestException || e is OperationCanceledException && !cancel.IsCancellationRequested)
        {
            throw new LabException("GitHub could not be reached. Check your connection and try again.", 503);
        }
    }

    /// <summary>The highest release above <paramref name="running"/> in GitHub's list, pre-releases included. It is a
    /// security update if any release above the running one is.</summary>
    public static NewRelease? Newest(string json, Version running, string? fileEnding)
    {
        try
        {
            using var list = JsonDocument.Parse(json);
            var newer = list.RootElement.EnumerateArray()
                .Where(r => !(r.TryGetProperty("draft", out var draft) && draft.ValueKind == JsonValueKind.True))
                .Select(r => (Release: r, Version: Version.TryParse(Text(r, "tag_name").TrimStart('v'), out var v) ? Three(v) : null))
                .Where(r => r.Version > running)
                .OrderByDescending(r => r.Version)
                .ToList();
            if (newer.Count == 0) return null;
            var (release, version) = newer[0];
            var asset = fileEnding is null || !release.TryGetProperty("assets", out var assets) ? default
                : assets.EnumerateArray().FirstOrDefault(a => Text(a, "name").EndsWith(fileEnding, StringComparison.Ordinal) && Ours(Text(a, "browser_download_url")) is not null);
            var found = asset.ValueKind == JsonValueKind.Object;
            var digest = found ? Text(asset, "digest") : "";
            return new NewRelease(version!.ToString(),
                newer.Any(r => SecurityTitle().IsMatch(Text(r.Release, "name")) || SecurityNote().IsMatch(Text(r.Release, "body"))),
                // Only links into this project are ever offered.
                Ours(Text(release, "html_url")) ?? Repository + "releases",
                found ? Text(asset, "browser_download_url") : null,
                found ? Text(asset, "name") : null,
                Digest().Match(digest) is { Success: true } sha ? sha.Groups[1].Value : null);
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            throw new LabException("GitHub's answer could not be read. Try again later.", 503);
        }
    }

    private static string Text(JsonElement item, string name) =>
        item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()! : "";
    private static string? Ours(string url) => url.StartsWith(Repository, StringComparison.Ordinal) ? url : null;
    private static Version Three(Version v) => new(v.Major, v.Minor, Math.Max(v.Build, 0));

    // The app teaches security, so the word alone means nothing: it has to announce a fix. See docs/agents/release.md.
    [GeneratedRegex(@"\bsecurity\s+(and\s+bug\s+)?(fix|update)", RegexOptions.IgnoreCase)]
    private static partial Regex SecurityTitle();
    [GeneratedRegex(@"^[ \t]*(?:[-*#]+[ \t]*)?(?:\*\*)?Security(?:[ \t]+fix(?:es)?)?(?:\*\*)?[ \t]*(?:[.:]|\r?$)", RegexOptions.IgnoreCase | RegexOptions.Multiline)]
    private static partial Regex SecurityNote();
    [GeneratedRegex("^sha256:([0-9a-f]{64})$")]
    private static partial Regex Digest();
}
