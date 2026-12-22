using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Http.Metadata;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace VeyraLabs.Tests;

public sealed class NativeAotTests
{
    /// <summary>
    /// The native build has no reflection to fall back on, so a request or response type missing from the JSON
    /// contexts stops it from working. The tests themselves run with reflection, which would hide that.
    /// </summary>
    [Fact]
    public void Every_api_type_is_in_a_source_generated_json_context()
    {
        using var app = new AppFactory();
        var generated = new JsonSerializerOptions(app.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions);
        foreach (var reflection in generated.TypeInfoResolverChain.OfType<DefaultJsonTypeInfoResolver>().ToArray())
            generated.TypeInfoResolverChain.Remove(reflection);

        var types = app.Services.GetRequiredService<EndpointDataSource>().Endpoints
            // SignalR's own endpoints do not use these options.
            .Where(e => e is RouteEndpoint route && route.RoutePattern.RawText!.StartsWith("/api", StringComparison.Ordinal))
            .SelectMany(e => e.Metadata.GetOrderedMetadata<IAcceptsMetadata>().Select(m => m.RequestType)
                .Concat(e.Metadata.GetOrderedMetadata<IProducesResponseTypeMetadata>().Select(m => m.Type)))
            .OfType<Type>().Where(t => t != typeof(void) && t != typeof(string)).Distinct().ToArray();

        Assert.True(types.Length > 20, "The endpoints no longer say which types they use.");
        Assert.Empty(types.Where(t => !generated.TryGetTypeInfo(t, out _)).Select(t => t.ToString()));
    }
}
