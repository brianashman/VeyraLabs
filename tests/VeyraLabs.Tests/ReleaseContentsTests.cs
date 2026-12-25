namespace VeyraLabs.Tests;

public class ReleaseContentsTests
{
    // The web half is checked by the build itself (vite.config.ts). The server half must stay behind the switch
    // that a released version number turns off.
    [Fact]
    public void The_recording_address_is_compiled_only_into_unreleased_versions()
    {
        var folder = AppContext.BaseDirectory;
        while (!File.Exists(Path.Combine(folder, "src", "VeyraLabs.Api", "Program.cs"))) folder = Path.GetDirectoryName(folder)!;
        var program = File.ReadAllText(Path.Combine(folder, "src", "VeyraLabs.Api", "Program.cs"));
        var at = program.IndexOf("\"/recording\"", StringComparison.Ordinal);
        var opened = program.LastIndexOf("#if TEST_BUILD", at, StringComparison.Ordinal);
        Assert.True(opened >= 0 && program.IndexOf("#endif", opened, StringComparison.Ordinal) > at);
    }
}
