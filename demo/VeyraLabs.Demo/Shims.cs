// What the app's definition code expects to find around it. The demo has one system, no problems of your own
// and no lessons.

namespace VeyraLabs.Api
{
    public sealed record OperatingSystemSupport(ILabCatalog Catalog);

    public static class OperatingSystems
    {
        public const string Linux = "linux";
        public static OperatingSystemSupport? Find(string id) => id == Linux ? new(LinuxCatalog.Instance) : null;
    }
}

namespace VeyraLabs.Api.Mine
{
    public static class MyContent
    {
        public static Exercises.ExerciseDefinition[] Problems() => [];
    }
}

namespace VeyraLabs.Api.Learning
{
    public static class LessonLibrary
    {
        public static readonly (string Os, string Id)[] All = [];
    }
}
