using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Provisioning;

namespace VeyraLabs.Api.Ai;

/// <summary>One downloaded model. Instances are the ids of the copies that are loaded now.</summary>
public sealed record ModelInfo(string Key, string Name, long SizeMb, bool Embedding, string[] Instances, int LoadedContext);
/// <summary>Managed is false when the server cannot load and unload models; Problem then says why.</summary>
/// <summary>Current is the model AI features would use now; Reason says why there is none. Loading is the model being loaded.</summary>
public sealed record ModelList(bool Managed, bool Local, ModelInfo[] Models, string Problem,
    string Selected = "", string Current = "", bool Ready = false, string Reason = "", string Loading = "");
public sealed record GpuInfo(string Name, long TotalMb, long UsedMb);
public sealed record MachineReading(HostMemory? Ram, GpuInfo[] Gpus);
public sealed record ModelRequest(string Model);
public sealed record InstanceRequest(string InstanceId);

/// <summary>Loads and unloads models on the configured server, and reads this computer's memory.</summary>
public sealed class LocalModels(AiClient ai, Store store, IVmHost host)
{
    private readonly SemaphoreSlim _probe = new(1, 1);
    private GpuInfo[] _gpus = [];
    private volatile string _loading = "";
    private long _probedAt = long.MinValue;

    private readonly object _asking = new();
    private ((string Endpoint, string Key, string Model) Server, Task<(ModelList List, bool Absent)> Answer, long At)? _asked;

    /// <summary>How long "nothing is listening" is believed before the server is tried again.</summary>
    private static readonly TimeSpan AbsentFor = TimeSpan.FromSeconds(3);

    /// <summary>
    /// The models the server has. Every page asks, so callers that arrive together share one question, and when nothing
    /// is listening that answer is kept for a moment. A server that answers is asked every time.
    /// </summary>
    public async Task<ModelList> ListAsync(CancellationToken cancel)
    {
        var settings = store.AiSettings();
        var server = (settings.Endpoint, settings.ApiKey, settings.Model);
        Task<(ModelList List, bool Absent)> answer;
        lock (_asking)
        {
            if (_asked is { } last && last.Server == server && (!last.Answer.IsCompleted
                || last.Answer.IsCompletedSuccessfully && last.Answer.Result.Absent && Environment.TickCount64 - last.At < AbsentFor.TotalMilliseconds))
                answer = last.Answer;
            else
            {
                // Not tied to one caller: the others are still waiting if that one goes away.
                answer = AskAsync(settings, CancellationToken.None);
                _asked = (server, answer, Environment.TickCount64);
            }
        }
        var (list, _) = await answer.WaitAsync(cancel);
        return list with { Loading = _loading };
    }

    /// <summary>Tries the server again on the next question, for when somebody is looking at the AI settings.</summary>
    public void Forget()
    {
        lock (_asking) _asked = null;
    }

    private async Task<(ModelList List, bool Absent)> AskAsync(AiSettings settings, CancellationToken cancel)
    {
        try { return (await ReadListAsync(settings, cancel), false); }
        catch (LabException e)
        {
            var local = new Uri(settings.Endpoint).IsLoopback;
            return (new(false, local, [], e.Message, settings.Model, "", false, e.Message), e is AiServerException { Answered: 0, Status: 502 });
        }
    }

    private async Task<ModelList> ReadListAsync(AiSettings settings, CancellationToken cancel)
    {
        var local = new Uri(settings.Endpoint).IsLoopback;
        var chosen = settings.Model;
        var models = await ai.ManagedModelsAsync(settings, cancel);
        if (models is not null)
        {
            var (current, reason) = AiClient.Choose(models, chosen);
            return new(true, local, models, "", chosen, current, current.Length > 0, reason, _loading);
        }
        const string cannot = "This server cannot load or unload models from here. LM Studio 0.4 or newer can.";
        if (await ai.KnownModelsAsync(settings, cancel) is { } reported)
        {
            var (current, _) = AiClient.Choose(reported, chosen);
            return new(false, local, [], cannot, chosen, current, current.Length > 0,
                current.Length > 0 ? "" : "No usable model is loaded. Load one in your AI server.", "");
        }
        // No loaded state to go by: usable whenever it lists a model.
        var listed = await ai.ListModelsAsync(settings, cancel);
        var first = chosen.Length > 0 ? chosen : listed.FirstOrDefault() ?? "";
        return new(false, local, [], cannot,
            chosen, first, first.Length > 0, first.Length > 0 ? "" : "The AI server has no chat model available.");
    }

    public async Task<ModelList> LoadAsync(string key)
    {
        Forget();
        var list = await ListAsync(CancellationToken.None);
        var model = list.Models.FirstOrDefault(m => m.Key == key) ?? throw new LabException("That model is not on the AI server.", 404);
        if (model.Instances.Length > 0) return list;
        // A second load of the same model would put a second copy in memory.
        if (Interlocked.CompareExchange(ref _loading, key, "") != "") throw new LabException("A model is already loading.", 409);
        try { await ai.LoadModelAsync(store.AiSettings(), key); }
        finally { _loading = ""; }
        Forget(); // a question asked while it loaded is out of date
        return await ListAsync(CancellationToken.None);
    }

    public async Task<ModelList> UnloadAsync(string instanceId)
    {
        var list = await ListAsync(CancellationToken.None);
        if (!list.Models.Any(m => m.Instances.Contains(instanceId))) throw new LabException("That model is not loaded.", 404);
        await ai.UnloadModelAsync(store.AiSettings(), instanceId);
        Forget();
        return await ListAsync(CancellationToken.None);
    }

    public async Task<MachineReading> ReadAsync(CancellationToken cancel)
    {
        HostMemory? ram = null;
        try { ram = host.Memory(); }
        catch (LabException) { }
        await _probe.WaitAsync(cancel);
        try
        {
            // Several open pages share one reading.
            if (_probedAt == long.MinValue || Environment.TickCount64 - _probedAt > 2000)
            {
                _gpus = await ProbeGpusAsync();
                _probedAt = Environment.TickCount64;
            }
            return new(ram, _gpus);
        }
        finally { _probe.Release(); }
    }

    // Only NVIDIA's driver tool is asked. Other cards are reported as unreadable rather than guessed.
    private static async Task<GpuInfo[]> ProbeGpusAsync()
    {
        var start = new ProcessStartInfo("nvidia-smi") { RedirectStandardOutput = true, CreateNoWindow = true };
        start.ArgumentList.Add("--query-gpu=name,memory.total,memory.used");
        start.ArgumentList.Add("--format=csv,noheader,nounits");
        try
        {
            using var process = Process.Start(start)!;
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            try
            {
                var output = await process.StandardOutput.ReadToEndAsync(limit.Token);
                await process.WaitForExitAsync(limit.Token);
                return process.ExitCode == 0 ? ParseGpus(output) : [];
            }
            catch (OperationCanceledException)
            {
                process.Kill(true);
                return [];
            }
        }
        catch (Win32Exception) { return []; } // not installed
    }

    public static GpuInfo[] ParseGpus(string csv) => csv.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(line => line.Split(',', StringSplitOptions.TrimEntries))
        .Where(p => p.Length == 3 && long.TryParse(p[1], CultureInfo.InvariantCulture, out _) && long.TryParse(p[2], CultureInfo.InvariantCulture, out _))
        .Select(p => new GpuInfo(p[0], long.Parse(p[1], CultureInfo.InvariantCulture), long.Parse(p[2], CultureInfo.InvariantCulture)))
        .ToArray();
}
