// Plays every demo problem in the published build, under Node: each one starts broken, and each way of fixing it
// that the app lists passes its checks. Run after "dotnet publish": node test.mjs <publish>/wwwroot/_framework
import { readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const framework = resolve(process.argv[2] ?? '');
const content = join(dirname(fileURLToPath(import.meta.url)), '../src/VeyraLabs.Api/Exercises/Content');
const { dotnet } = await import(pathToFileURL(join(framework, 'dotnet.js')));
const { getAssemblyExports, getConfig } = await dotnet.create();
const demo = (await getAssemblyExports(getConfig().mainAssemblyName)).VeyraLabs.Demo.Demo;

const problems = JSON.parse(demo.Problems());
assert.equal(problems.length, 3);
let checked = 0;
for (const { id } of problems) {
  const source = JSON.parse(readFileSync(join(content, `${id}.exercise.json`), 'utf8'));
  const ways = [source.solution, ...(source.approaches ?? []).map((a) => a.solution).filter(Boolean)];
  for (const solution of ways) {
    const started = JSON.parse(demo.Start(id, 4711, 100, 30));
    assert.match(demo.Write(''), /Simulated server/);
    assert.equal(JSON.parse(demo.Submit()).card.resolved, false, `${id} is not broken to start with`);
    const user = started.ticket.match(/account (\w+)/)?.[1] ?? '';
    for (const command of solution) demo.Write(command.replaceAll('{user}', user) + '\r');
    const { card } = JSON.parse(demo.Submit());
    assert.ok(card.resolved, `${id}: ${solution.join(' ; ')} -> ${JSON.stringify(card.checks)}`);
    assert.equal(card.score, 100);
    checked++;
  }
}

// Hints run out, cost points, and leaving the shell gives another one.
demo.Start('inventory-offline', 1, 80, 24);
let hints = 0;
while (demo.Hint()) hints++;
assert.equal(hints, 4);
assert.equal(JSON.parse(demo.Submit()).card.breakdown.find((l) => l.label === 'Hints used: 4').points, -40);
assert.match(demo.Write('exit\r'), /logout[\s\S]*student@veyra-sim/);
assert.match(demo.Write('whoami\r'), /student/);
console.log(`ok: ${problems.length} problems, ${checked} fixes`);
process.exit(0);
