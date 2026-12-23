using System.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api;
using VeyraLabs.Api.Services;
using Xunit.Abstractions;

namespace VeyraLabs.Tests;

/// <summary>
/// What a loaded model says on a varied set of walkthroughs, printed beside the real output so that a person can judge
/// it. It only runs when asked:  $env:VEYRALABS_MEASURE="1"; dotnet test --filter WalkExplanation -l "console;verbosity=detailed"
/// </summary>
public sealed class WalkExplanationMeasurement(ITestOutputHelper output)
{
    private static readonly string[] Sample =
    [
        "account-two-locks", "backup-disk-full", "backup-monthly", "disk-deleted-log", "disk-no-inodes", "inventory-firewall-block",
        "inventory-hosts-ignored", "inventory-environment-file", "share-new-files", "sudo-wrong-group", "process-runaway", "report-silent-failure",
    ];

    [Fact]
    public async Task What_the_model_says_about_each_step()
    {
        if (Environment.GetEnvironmentVariable("VEYRALABS_MEASURE") != "1") return;
        using var app = new AppFactory();
        _ = app.Server;
        var services = app.Services;
        var attempts = services.GetRequiredService<AttemptService>();
        var walks = services.GetRequiredService<Walkthroughs>();
        var terminals = services.GetRequiredService<TerminalRegistry>();
        var (said, refused, watch) = (0, 0, Stopwatch.StartNew());
        foreach (var id in Sample)
        {
            var attempt = await attempts.StartAsync(id, null, 11, false);
            await terminals.OpenAsync(id, attempts.Terminal(attempt.Id), 120, 30, CancellationToken.None, attemptId: attempt.Id);
            var walk = walks.Start(attempt.Id);
            output.WriteLine($"\n######## {id}: {attempt.Ticket}");
            for (var step = 0; step < walk.Total; step++)
            {
                var before = await walks.SayAsync(attempt.Id, step, false, CancellationToken.None);
                var ran = (await walks.RunAsync(attempt.Id, step, CancellationToken.None)).Steps[step];
                var after = await walks.SayAsync(attempt.Id, step, true, CancellationToken.None);
                output.WriteLine($"\n[{step + 1}] $ {ran.Command}");
                output.WriteLine($"  BEFORE ({(before.By.Length > 0 ? "model" : "app " + before.Note)}): {before.Text}");
                output.WriteLine($"  OUTPUT: {(ran.Output.Length > 700 ? ran.Output[..700] + "…" : ran.Output).ReplaceLineEndings("\n          ")}");
                output.WriteLine($"  AFTER ({(after.By.Length > 0 ? "model" : "app " + after.Note)}): {after.Text}");
                foreach (var say in (WalkSay[])[before, after])
                    if (say.By.Length > 0) said++;
                    else if (say.Note.Length > 0) refused++;
            }
        }
        output.WriteLine($"\nWritten by the model: {said}. Replaced by the app's wording: {refused}. {watch.Elapsed.TotalSeconds:F0} s.");
    }
}
