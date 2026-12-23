using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Primitives;

namespace VeyraLabs.Api;

/// <summary>
/// The one-file build (publish with -p:SingleFile=true) carries the web app, the investigation scenarios and SQLite
/// inside the program. Web files are served straight from it. SQLite and the scenarios have to be real files, so they
/// are written under the data folder at start. A "scenarios" or "wwwroot" folder beside the program still comes first.
/// </summary>
public static class SingleFile
{
    private static readonly Assembly Self = typeof(SingleFile).Assembly;

    public static bool Active { get; } = Self.GetManifestResourceInfo("web/index.html") is not null;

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

    /// <summary>The web app as built in, behind any wwwroot folder beside the program.</summary>
    public static IFileProvider WebFiles()
    {
        var beside = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        var builtIn = new Embedded();
        return Directory.Exists(beside) ? new CompositeFileProvider(new PhysicalFileProvider(beside), builtIn) : builtIn;
    }

    private sealed class Embedded : IFileProvider
    {
        private readonly Dictionary<string, string> _names = Self.GetManifestResourceNames()
            .Where(n => n.StartsWith("web/", StringComparison.Ordinal))
            .ToDictionary(n => n[4..].Replace('\\', '/'), n => n, StringComparer.OrdinalIgnoreCase);
        private readonly DateTimeOffset _built = File.GetLastWriteTimeUtc(Environment.ProcessPath!);

        public IFileInfo GetFileInfo(string subpath) => _names.TryGetValue(subpath.TrimStart('/'), out var name)
            ? new Resource(name, Path.GetFileName(subpath), _built) : new NotFoundFileInfo(subpath);

        public IDirectoryContents GetDirectoryContents(string subpath) => NotFoundDirectoryContents.Singleton;

        public IChangeToken Watch(string filter) => NullChangeToken.Singleton;
    }

    private sealed class Resource(string resource, string name, DateTimeOffset built) : IFileInfo
    {
        public bool Exists => true;
        public long Length
        {
            get
            {
                using var stream = CreateReadStream();
                return stream.Length;
            }
        }
        public string? PhysicalPath => null;
        public string Name => name;
        public DateTimeOffset LastModified => built;
        public bool IsDirectory => false;
        public Stream CreateReadStream() => Self.GetManifestResourceStream(resource)!;
    }
}
