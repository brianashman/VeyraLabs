using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Labs.Provisioning;

namespace VeyraLabs.Api.Services;

/// <summary>Says which requests are work worth showing, in the learner's words.</summary>
public static class JobTracking
{
    public static (string Title, string Detail, bool Keep)? Describe(HttpContext context)
    {
        if (!HttpMethods.IsPost(context.Request.Method)) return null;
        var parts = (context.Request.Path.Value ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries);
        var services = context.RequestServices;

        string Attempt(string id) => services.GetRequiredService<Store>().FindAttempt(id) is { } a
            ? InvestigationKind.Find(a.ExerciseId)?.Title ?? services.GetRequiredService<ExerciseLibrary>().Find(a.ExerciseId)?.Title ?? "" : "";
        string Lab(string id) => services.GetRequiredService<Store>().Labs().FirstOrDefault(l => l.Id == id)?.Name ?? "";
        string Model() => services.GetRequiredService<Store>().AiSettings().Model is { Length: > 0 } m ? m : "Model chosen automatically";

        return parts switch
        {
            ["api", "provision", "image"] => ("Downloading Ubuntu's server image",
                $"About {UbuntuImage.ApproximateMb} MB from cloud-images.ubuntu.com, saved to {services.GetRequiredService<UbuntuImage>().FilePath}", true),
            ["api", "provision", "vms"] => ("Creating a lab VM",
                $"New VM files go in {services.GetRequiredService<Provisioner>().Settings().Folder}", true),
            ["api", "ai", "models", "load"] => ("Loading an AI model", "Into this computer's memory, by LM Studio", true),
            ["api", "ai", "models", "unload"] => ("Unloading an AI model", "Frees the memory it used", true),
            ["api", "attempts"] => ("Setting up a problem", "", false),
            ["api", "ask"] => ("Building a lab", Model(), false),
            ["api", "questions", "generate"] => ("Writing questions", Model(), false),
            ["api", "skills", "summary"] => ("Summing up your skills", Model(), false),
            ["api", "investigations"] => ("Generating an investigation", "Veyra is simulating the company and its logs", false),
            ["api", "investigations", var id, "submit"] => ("Grading your conclusions", Attempt(id), false),
            ["api", "soc", "shifts"] => ("Starting a shift", "Veyra is simulating several companies and their logs", false),
            ["api", "soc", "shifts", var id, "submit"] => ("Grading your shift", Attempt(id), false),
            ["api", "attempts", var id, "submit"] => ("Checking your work", Attempt(id), false),
            ["api", "attempts", var id, "reset"] => ("Starting a problem over", Attempt(id), false),
            ["api", "attempts", var id, "abandon"] => ("Stopping a problem", Attempt(id), false),
            ["api", "attempts", var id, "restore"] => ("Restoring a VM", Attempt(id), true),
            ["api", "attempts", var id, "save"] => ("Saving progress in a VM snapshot", Attempt(id), true),
            ["api", "attempts", var id, "resume"] => ("Loading a saved problem", Attempt(id), true),
            ["api", "attempts", var id, "delete-save"] => ("Deleting a saved copy", Attempt(id), true),
            ["api", "attempts", var id, "review"] => ("AI is reviewing your explanation", $"{Attempt(id)}. {Model()}", true),
            ["api", "attempts", var id, "chat"] => ("AI is answering your question", $"{Attempt(id)}. {Model()}", true),
            ["api", "studio", "sessions", _, "messages"] => ("AI is drafting an exercise", Model(), true),
            ["api", "labs", var id, "snapshot"] => ("Taking a baseline snapshot", Lab(id), true),
            ["api", "labs", var id, "restore"] => ("Restoring a VM", Lab(id), true),
            ["api", "labs", var id, "check"] => ("Checking a lab VM", Lab(id), false),
            ["api", "vms", var id, "start"] => ("Starting a VM", Lab(id), true),
            ["api", "vms", var id, "shutdown"] => ("Shutting a VM down", Lab(id), true),
            ["api", "vms", var id, "sandbox-reset"] => ("Resetting a scratch container", Lab(id), true),
            ["api", "labs"] => ("Registering a lab VM", "", false),
            _ => null,
        };
    }
}
