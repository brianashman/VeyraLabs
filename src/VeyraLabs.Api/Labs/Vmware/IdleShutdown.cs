using System.Collections.Concurrent;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Labs.Vmware;

public sealed record VmIdleSettings(bool Enabled = false, int Minutes = 60)
{
    public VmIdleSettings Validated() =>
        Minutes is >= 5 and <= 1440 ? this : throw new LabException("Choose between 5 minutes and 24 hours.");
}

/// <summary>
/// Shuts down registered VMs that have not been used for the chosen time. Off unless the learner turns it on.
/// A VM is in use while it has an open terminal or Veyra Labs is working on a VM; use outside Veyra Labs cannot be
/// seen. Every shutdown is announced first and is a clean one.
/// </summary>
public sealed class IdleShutdown(Store store, Func<LabRecord, CancellationToken, Task<bool>> isRunning, Func<bool> busy,
    Func<string, bool> inUse, Func<LabRecord, int, Task> shutDown, ILogger? logger = null) : BackgroundService
{
    public static readonly TimeSpan Warning = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan Every = TimeSpan.FromSeconds(20);

    private sealed record Watch(DateTimeOffset LastUsed, DateTimeOffset? WarnedAt);
    private readonly ConcurrentDictionary<string, Watch> _watches = new();

    /// <summary>Starts the wait again, because the learner did something with this VM.</summary>
    public void Touch(string labId) => _watches[labId] = new(DateTimeOffset.UtcNow, null);

    /// <summary>When this VM will be shut down, once that is close enough to warn about.</summary>
    public DateTimeOffset? ShutsDownAt(string labId) =>
        store.VmIdle() is { Enabled: true } settings && _watches.TryGetValue(labId, out var w) && w.WarnedAt is { } warned
            ? Due(w.LastUsed, warned, settings)
            : null;

    // Never sooner than the warning period after the warning, even if the computer slept through the wait.
    private static DateTimeOffset Due(DateTimeOffset lastUsed, DateTimeOffset warned, VmIdleSettings settings)
    {
        var idle = lastUsed + TimeSpan.FromMinutes(settings.Minutes);
        return idle > warned + Warning ? idle : warned + Warning;
    }

    public async Task TickAsync(DateTimeOffset now, CancellationToken cancel)
    {
        var settings = store.VmIdle();
        if (!settings.Enabled)
        {
            _watches.Clear();
            return;
        }
        foreach (var lab in store.Labs())
        {
            if (!await isRunning(lab, cancel))
            {
                _watches.TryRemove(lab.Id, out _);
                continue;
            }
            var watch = _watches.GetOrAdd(lab.Id, _ => new(now, null));
            if (busy() || inUse(lab.Id))
            {
                _watches[lab.Id] = new(now, null);
                continue;
            }
            if (now - watch.LastUsed < TimeSpan.FromMinutes(settings.Minutes) - Warning) continue;
            if (watch.WarnedAt is not { } warned)
            {
                _watches[lab.Id] = watch with { WarnedAt = now };
                continue;
            }
            if (now < Due(watch.LastUsed, warned, settings)) continue;
            // A failure waits a full period before trying again.
            _watches[lab.Id] = new(now, null);
            try { await shutDown(lab, settings.Minutes); }
            catch (LabException e) { logger?.LogWarning("Could not shut down {Lab}: {Reason}", lab.Name, e.Message); }
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        using var timer = new PeriodicTimer(Every);
        while (await timer.WaitForNextTickAsync(stopping))
        {
            try { await TickAsync(DateTimeOffset.UtcNow, stopping); }
            catch (Exception e) when (e is not OperationCanceledException) { logger?.LogWarning(e, "The idle VM check failed."); }
        }
    }
}
