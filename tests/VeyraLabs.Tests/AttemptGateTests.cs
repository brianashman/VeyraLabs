using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class AttemptGateTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-gate-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    /// <summary>A VM tool that answers only when the test says so.</summary>
    private sealed class Stuck(Task<string> answer) : IVmrun
    {
        public bool Available => true;
        public Task<string> RunAsync(CancellationToken cancel, params string[] args) => answer;
    }

    [Fact]
    public async Task A_long_job_on_a_vm_does_not_hold_up_a_simulated_server()
    {
        var vmx = Path.Combine(_directory, "lab.vmx");
        File.WriteAllLines(vmx, ["guestOS = \"ubuntu-64\"", "ethernet0.present = \"TRUE\"",
            "ethernet0.connectionType = \"hostonly\"", "ethernet0.generatedAddress = \"00:0c:29:aa:bb:cc\""]);
        var store = new Store(Path.Combine(_directory, "gate.sqlite"));
        store.SaveLab(new LabRecord("lab1", "Lab", vmx, "192.168.69.2", 22, "veyralab", "k", "f", "machine-1", "", DateTimeOffset.UtcNow));
        var answer = new TaskCompletionSource<string>();
        var attempts = new AttemptService(store, new ExerciseLibrary(), new VmwareLabs(new Stuck(answer.Task), null!, store, _ => true));

        var job = attempts.RestoreLabAsync("lab1", confirmed: true);
        Assert.False(job.IsCompleted);

        var simulated = Task.Run(async () =>
        {
            var id = (await attempts.StartAsync("inventory-offline", null, 1, false)).Id;
            await attempts.HealthAsync(id);
            await attempts.SubmitAsync(id, "The service user could not read the config.");
        });
        Assert.Same(simulated, await Task.WhenAny(simulated, Task.Delay(TimeSpan.FromSeconds(20))));
        await simulated;

        answer.SetException(new InvalidOperationException("done"));
        await Assert.ThrowsAnyAsync<Exception>(() => job);
    }
}
