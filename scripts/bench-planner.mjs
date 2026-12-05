#!/usr/bin/env node
/**
 * Worst-case planner timings per formation, for squads of 10 to 20 outfield players with random
 * ratings, with and without like-for-like swaps.
 *
 *   node scripts/bench-planner.mjs            # with the JIT, like a laptop browser
 *   node --jitless scripts/bench-planner.mjs  # without, closer to Hermes on a phone
 *   node scripts/bench-planner.mjs 433,442    # only these formations
 *
 * Random squads (many positions rated "no") are the hard case; the demo squad shows a realistic one.
 *
 * The core is bundled to plain JavaScript first (Node's TypeScript support needs WebAssembly, which
 * --jitless turns off).
 */
import { build } from 'rolldown';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = join(tmpdir(), `bench-planner-${process.pid}.mjs`);
await build({
  input: new URL('../src/core/index.ts', import.meta.url).pathname,
  output: { file, format: 'esm' },
  logLevel: 'silent',
});
const { ROLES, FORMATIONS, demoSquad, generatePlan, getFormation } = await import(pathToFileURL(file).href);

function random(seed) {
  let a = seed;
  return () => (a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

/** A squad with one preferred position each and random OK / emergency ratings elsewhere. */
function squad(outfield, seed) {
  const rand = random(seed);
  const usual = ['LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW', 'CB', 'CM', 'ST', 'RB', 'LW', 'DM', 'AM', 'RW', 'CB', 'CM'];
  const players = [{ id: 'gk', name: 'gk', ratings: { GK: 3 } }];
  for (let i = 0; i < outfield; i++) {
    const ratings = {};
    for (const role of ROLES) {
      if (role === 'GK') continue;
      const x = rand();
      ratings[role] = x < 0.25 ? 2 : x < 0.45 ? 1 : 0;
    }
    ratings[usual[i]] = 3;
    players.push({ id: `p${String(i).padStart(2, '0')}`, name: `p${i}`, ratings });
  }
  return players;
}

const ids = process.argv[2] ? process.argv[2].split(',') : FORMATIONS.map((f) => f.id);

console.log('Demo squad (realistic ratings), 11 to 14 outfield players:');
let demoWorst = 0;
for (const id of ids) {
  let worst = 0;
  let next = 0;
  const demo = demoSquad(() => `d${String(next++).padStart(2, '0')}`);
  for (let drop = 0; drop <= 3; drop++) {
    for (const strictSwaps of [false, true]) {
      const start = performance.now();
      generatePlan({ formation: getFormation(id), players: demo.slice(0, demo.length - drop), strictSwaps, timeLimitMs: 60_000 });
      worst = Math.max(worst, performance.now() - start);
    }
  }
  demoWorst = Math.max(demoWorst, worst);
  console.log(`${getFormation(id).name.padEnd(14)} worst ${worst.toFixed(0).padStart(6)} ms`);
}
console.log(`demo worst: ${demoWorst.toFixed(0)} ms\n`);

console.log('Random squads, 10 to 20 outfield players:');
let overall = 0;
for (const id of ids) {
  let worst = 0;
  let worstCase = '';
  let cutShort = 0;
  for (const outfield of [10, 11, 12, 13, 14, 15, 16, 18, 20]) {
    for (const strictSwaps of [false, true]) {
      for (let seed = 1; seed <= 2; seed++) {
        const start = performance.now();
        const plan = generatePlan({ formation: getFormation(id), players: squad(outfield, seed * 7 + outfield), strictSwaps, timeLimitMs: 60_000 });
        const ms = performance.now() - start;
        if (!plan.optimal) cutShort++;
        if (ms > worst) {
          worst = ms;
          worstCase = `${outfield} outfield, ${strictSwaps ? 'like-for-like' : 'shifts allowed'}`;
        }
      }
    }
  }
  overall = Math.max(overall, worst);
  console.log(`${getFormation(id).name.padEnd(14)} worst ${worst.toFixed(0).padStart(6)} ms  (${worstCase})${cutShort ? `  ${cutShort} cut short` : ''}`);
}
console.log(`overall worst: ${overall.toFixed(0)} ms`);
