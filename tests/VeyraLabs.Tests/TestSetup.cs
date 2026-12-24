using System.Runtime.CompilerServices;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Tests;

internal static class TestSetup
{
    // Every test database is deleted afterwards, and waiting for the disk on each write was most of the run.
    [ModuleInitializer]
    internal static void Start() => Store.FlushEveryWrite = false;
}
