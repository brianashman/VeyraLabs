namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>What a slow VM task is doing right now. Null fields mean nothing is running.</summary>
public sealed record LabStatus(string? Step, DateTimeOffset? StartedAt);

/// <summary>
/// One slow VM task at a time: snapshot, preparation and restore must never overlap on a VM.
/// The current step is what the browser shows while the learner waits.
/// </summary>
public sealed class LabActivity
{
    private readonly Lock _lock = new();
    private LabStatus _status = new(null, null);

    /// <summary>Told each step as it starts, so it can be kept in the activity log.</summary>
    public Action<string>? Reported { get; set; }

    public LabStatus Status
    {
        get { lock (_lock) return _status; }
    }

    public IDisposable Begin(string step)
    {
        lock (_lock)
        {
            if (_status.Step is not null)
                throw new LabException($"The VM is still busy: {_status.Step} Wait for that to finish.", 409);
            _status = new(step, DateTimeOffset.UtcNow);
        }
        Reported?.Invoke(step);
        return new Ending(this);
    }

    public void Step(string step)
    {
        lock (_lock) _status = _status with { Step = step };
        Reported?.Invoke(step);
    }

    private sealed class Ending(LabActivity owner) : IDisposable
    {
        public void Dispose()
        {
            lock (owner._lock) owner._status = new(null, null);
        }
    }
}
