using System.IO.Compression;
using System.Reflection;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Primitives;

namespace VeyraLabs.Api;

/// <summary>
/// The one-file build (publish with -p:SingleFile=true) carries the web app, the investigation scenarios and SQLite
/// inside the program. Web files are served straight from it, most of them held compressed. SQLite and the scenarios have
/// to be real files, so they are written under the data folder at start. A "scenarios" or "wwwroot" folder beside the program still comes first.
/// </summary>
public static class SingleFile
{
    private static readonly Assembly Self = typeof(SingleFile).Assembly;

    public static bool Active { get; } = Self.GetManifestResourceInfo("web/index.html.br") is not null
        || Self.GetManifestResourceInfo("web/index.html") is not null;

    /// <summary>Writes out what must be on disk. Returns the scenarios folder to read.</summary>
    public static string Unpack(string dataDirectory)
    {
        var folder = Path.Combine(dataDirectory, "bundle");
        foreach (var name in Self.GetManifestResourceNames())
        {
            var resource = name.Replace('\\', '/');
            if (!resource.StartsWith("scenarios/", StringComparison.Ordinal) && !resource.StartsWith("native/", StringComparison.Ordinal)) continue;
            var path = Path.Combine(folder, resource);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            using var content = Self.GetManifestResourceStream(name)!;
            var bytes = new byte[content.Length];
            content.ReadExactly(bytes);
            // Left alone when unchanged, so a second copy of the app is not blocked by a file in use.
            if (!File.Exists(path) || !File.ReadAllBytes(path).AsSpan().SequenceEqual(bytes)) File.WriteAllBytes(path, bytes);
            if (resource.StartsWith("native/", StringComparison.Ordinal)) NativeLibrary.Load(path);
        }
        var beside = Path.Combine(AppContext.BaseDirectory, "scenarios");
        return Directory.Exists(beside) ? beside : Path.Combine(folder, "scenarios");
    }

    /// <summary>Serves the web app as built in. A wwwroot folder beside the program comes first.</summary>
    public static void UseWebFiles(this WebApplication app)
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        var beside = Directory.Exists(folder) ? new PhysicalFileProvider(folder) : null;
        IFileProvider With(Embedded builtIn) => beside is null ? builtIn : new CompositeFileProvider(beside, builtIn);
        app.Environment.WebRootFileProvider = With(new Embedded(compressed: false));
        app.UseDefaultFiles();

        // A browser that takes brotli, as all current ones do, is sent the bytes as they are held.
        var held = new Embedded(compressed: true);
        app.UseWhen(
            context => context.Request.Headers.AcceptEncoding.ToString().Split(',').Any(e => e.Trim() == "br")
                && beside?.GetFileInfo(context.Request.Path.Value ?? "").Exists != true,
            branch => branch.UseStaticFiles(new StaticFileOptions
            {
                FileProvider = held,
                OnPrepareResponse = file =>
                {
                    file.Context.Response.Headers.ContentEncoding = "br";
                    file.Context.Response.Headers.Vary = "Accept-Encoding";
                },
            }));
        app.UseStaticFiles();
    }

    /// <summary>
    /// The built-in web files by their web names. With <paramref name="compressed"/>, only the ones held compressed,
    /// as held; without it, every file as it was before the build.
    /// </summary>
    private sealed class Embedded(bool compressed) : IFileProvider
    {
        private const string Suffix = ".br";
        private readonly Dictionary<string, (string Resource, bool Unpack)> _names = Self.GetManifestResourceNames()
            .Where(n => n.StartsWith("web/", StringComparison.Ordinal) && (!compressed || n.EndsWith(Suffix, StringComparison.Ordinal)))
            .ToDictionary(
                n => (n.EndsWith(Suffix, StringComparison.Ordinal) ? n[4..^Suffix.Length] : n[4..]).Replace('\\', '/'),
                n => (n, !compressed && n.EndsWith(Suffix, StringComparison.Ordinal)),
                StringComparer.OrdinalIgnoreCase);
        private readonly ConcurrentDictionary<string, byte[]> _unpacked = new();
        private readonly DateTimeOffset _built = File.GetLastWriteTimeUtc(Environment.ProcessPath!);

        public IFileInfo GetFileInfo(string subpath)
        {
            if (!_names.TryGetValue(subpath.TrimStart('/'), out var file)) return new NotFoundFileInfo(subpath);
            Func<Stream> open = file.Unpack
                ? () => new MemoryStream(_unpacked.GetOrAdd(file.Resource, Unpacked), writable: false)
                : () => Self.GetManifestResourceStream(file.Resource)!;
            return new Resource(open, Path.GetFileName(subpath), _built);
        }

        private static byte[] Unpacked(string resource)
        {
            using var held = new BrotliStream(Self.GetManifestResourceStream(resource)!, CompressionMode.Decompress);
            var plain = new MemoryStream();
            held.CopyTo(plain);
            return plain.ToArray();
        }

        public IDirectoryContents GetDirectoryContents(string subpath) => NotFoundDirectoryContents.Singleton;

        public IChangeToken Watch(string filter) => NullChangeToken.Singleton;
    }

    private sealed class Resource(Func<Stream> open, string name, DateTimeOffset built) : IFileInfo
    {
        public bool Exists => true;
        public long Length
        {
            get
            {
                using var stream = open();
                return stream.Length;
            }
        }
        public string? PhysicalPath => null;
        public string Name => name;
        public DateTimeOffset LastModified => built;
        public bool IsDirectory => false;
        public Stream CreateReadStream() => open();
    }
}
