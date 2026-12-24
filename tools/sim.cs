#:project ../src/VeyraLabs.Api/VeyraLabs.Api.csproj
#:property PublishAot=false
// ".\vl sim": one simulated server with a problem's fault in it, the given commands run on it, and which checks then
// pass. No app, no browser, no VM.
using Veyra.Labs;
using Veyra.Labs.Environments;
using Veyra.Labs.Simulated;
using VeyraLabs.Api.Exercises;

var rest = args.ToList();
var seed = 1;
if (rest.IndexOf("--seed") is >= 0 and var at) { seed = int.Parse(rest[at + 1]); rest.RemoveRange(at, 2); }
if (rest.Count == 0)
{
    Console.WriteLine("""
        .\vl sim <problem id|-> [--seed n] ["command" ...]

          .\vl sim sudo                                  the ticket, and which checks fail to begin with
          .\vl sim sudo "cat /etc/sudoers" "sudo ..."    run commands in order, then the checks
          .\vl sim - "systemctl list-units"              a healthy server
        """);
    return;
}

var lab = new SimulatedLab();
ExerciseDefinition? problem = null;
if (rest[0] != "-")
{
    var library = new ExerciseLibrary();
    var found = library.Find(rest[0]);
    if (found is null)
    {
        Console.WriteLine($"No problem \"{rest[0]}\". Like it: {string.Join(", ", library.Offering.Select(d => d.Id).Where(id => id.Contains(rest[0])).Take(12))}");
        Environment.ExitCode = 1;
        return;
    }
    problem = ExerciseLibrary.Instantiate(found, seed);
    foreach (var step in problem.Operations) lab.Machine.Apply(step);
    if (rest.Count == 1) Console.WriteLine($"{problem.Title}\n{problem.Ticket}\n");
}

foreach (var line in rest.Skip(1))
{
    Console.WriteLine($"$ {line}");
    var result = new SimCommands(lab.Machine) { Interactive = false }.Run(line);
    var said = (result.Output + result.Error).TrimEnd();
    if (said.Length > 0) Console.WriteLine(said);
    if (result.Code != 0) Console.WriteLine($"[exit {result.Code}]");
}

if (problem is null) return;
var probes = problem.Checks.Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
Console.WriteLine("Checks:");
for (var i = 0; i < probes.Length; i++)
    Console.WriteLine($"  {(probes[i].Passes(outputs[i]) ? "pass" : "FAIL")}  {probes[i].Command}{(problem.Checks[i].Collateral ? "  (must stay)" : "")}");
