using System.Collections.Concurrent;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Services;

/// <summary>One piece of work the app did or is doing. Error is empty unless it failed.</summary>
public sealed record Job(string Id, string Title, string Detail, string Step, DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string Error);

/// <summary>
/// What is running and what has finished, so nothing slow or large happens unseen. Work is wrapped in
/// <see cref="TrackAsync"/>; anything it calls can report its current step without knowing who is listening.
/// </summary>
public sealed class JobLog
{
    private static readonly TimeSpan Quick = TimeSpan.FromSeconds(2);
    private readonly Store _store;
    private readonly ConcurrentDictionary<string, Job> _running = new();
    private readonly AsyncLocal<string?> _current = new();

    public JobLog(Store store) => _store = store;

    public Job[] List() => [.. _running.Values.OrderByDescending(j => j.StartedAt), .. _store.Jobs(50)];

    /// <summary>Quick work that succeeded is not kept unless it reported a step or <paramref name="keep"/> is set.</summary>
    public async Task TrackAsync(string title, string detail, bool keep, Func<Task> work)
    {
        var id = Guid.NewGuid().ToString("n");
        _running[id] = new(id, title, detail, "", DateTimeOffset.UtcNow, null, "");
        _current.Value = id;
        var error = "";
        var worthKeeping = keep;
        try { await work(); }
        catch (LabException e)
        {
            error = e.Message;
            if (e.Status == 400) worthKeeping = false; // a typing mistake, already shown where it was made
            else worthKeeping = true;
            throw;
        }
        catch (OperationCanceledException)
        {
            (error, worthKeeping) = ("Stopped before it finished.", true);
            throw;
        }
        catch
        {
            (error, worthKeeping) = ("Something unexpected went wrong. The Veyra Labs window has the details.", true);
            throw;
        }
        finally
        {
            _running.TryRemove(id, out var job);
            var ended = DateTimeOffset.UtcNow;
            if (job is not null && (worthKeeping || job.Step.Length > 0 || ended - job.StartedAt >= Quick))
                // A list that cannot be written must not take the place of the work's own failure.
                try { _store.SaveJob(job with { EndedAt = ended, Error = error }); }
                catch (Microsoft.Data.Sqlite.SqliteException) { }
        }
    }

    public void Step(string step)
    {
        if (_current.Value is { } id && _running.TryGetValue(id, out var job)) _running[id] = job with { Step = step };
    }
}
