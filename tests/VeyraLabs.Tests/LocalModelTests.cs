using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Ai;

namespace VeyraLabs.Tests;

/// <summary>Stands in for LM Studio's model management API. Loading a real model is checked by hand.</summary>
public sealed class FakeModelManager : HttpMessageHandler
{
    public List<(string Path, string Body)> Posts { get; } = [];
    public bool Loaded;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
    {
        if (request.Method == HttpMethod.Post)
        {
            var path = request.RequestUri!.AbsolutePath;
            Posts.Add((path, await request.Content!.ReadAsStringAsync(cancel)));
            Loaded = path.EndsWith("/load");
            return Json("""{"instance_id":"small-model"}""");
        }
        var instances = Loaded ? """[{"id":"small-model","config":{"context_length":4096}}]""" : "[]";
        return Json($$"""{"models":[{"type":"llm","key":"small-model","display_name":"Small","size_bytes":2147483648,"loaded_instances":{{instances}}}]}""");
    }

    private static HttpResponseMessage Json(string text) => new(HttpStatusCode.OK) { Content = new StringContent(text, Encoding.UTF8, "application/json") };
}

public sealed class LocalModelTests : IDisposable
{
    private readonly FakeModelManager _server = new();
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public LocalModelTests() => _http = _app
        .WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<HttpMessageHandler>(_server)))
        .CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    [Fact]
    public async Task A_listed_model_can_be_loaded_and_unloaded()
    {
        var loaded = await (await _http.PostAsJsonAsync("/api/ai/models/load", new { model = "small-model" })).Content.ReadFromJsonAsync<ModelList>();
        var model = Assert.Single(loaded!.Models);
        Assert.Equal((2048, 4096), ((int)model.SizeMb, model.LoadedContext));
        Assert.True(loaded.Managed && loaded.Local);

        var unloaded = await (await _http.PostAsJsonAsync("/api/ai/models/unload", new { instanceId = "small-model" })).Content.ReadFromJsonAsync<ModelList>();
        Assert.Empty(Assert.Single(unloaded!.Models).Instances);
        Assert.Equal(["/api/v1/models/load", "/api/v1/models/unload"], _server.Posts.Select(p => p.Path));
    }

    [Fact]
    public async Task Unknown_models_are_refused_without_asking_the_server_to_act()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _http.PostAsJsonAsync("/api/ai/models/load", new { model = "other" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.PostAsJsonAsync("/api/ai/models/unload", new { instanceId = "small-model" })).StatusCode);
        Assert.Empty(_server.Posts);
    }

    [Fact]
    public void Graphics_memory_is_read_from_the_driver_report()
    {
        var gpu = Assert.Single(LocalModels.ParseGpus("NVIDIA GeForce RTX 4070 Ti SUPER, 16376, 8812\r\nbroken line\r\n"));
        Assert.Equal(("NVIDIA GeForce RTX 4070 Ti SUPER", 16376L, 8812L), (gpu.Name, gpu.TotalMb, gpu.UsedMb));
    }
}

public sealed class ModelChoiceTests
{
    private static ModelInfo Model(string key, bool loaded, bool embedding = false) =>
        new(key, key.ToUpperInvariant(), 1000, embedding, loaded ? [key] : [], 0);

    [Fact]
    public void Only_a_loaded_chat_model_is_ever_used()
    {
        ModelInfo[] models = [Model("embed", true, embedding: true), Model("big", false), Model("small", true)];

        Assert.Equal("small", AiClient.Choose(models, "").Model);
        Assert.Equal("small", AiClient.Choose(models, "small").Model);
        var (model, reason) = AiClient.Choose(models, "big");
        Assert.Equal("", model); // never swapped for another, and never loaded unasked
        Assert.Contains("BIG is not loaded", reason);
        Assert.Equal("", AiClient.Choose([Model("big", false)], "").Model);
    }
}
