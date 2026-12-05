import { describe, expect, it } from 'vitest';
import { Assignment } from './hungarian';

function random(seed: number) {
  let a = seed;
  return () => (a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function matrix(n: number, seed: number, max = 100): Float64Array {
  const rand = random(seed);
  return Float64Array.from({ length: n * n }, () => Math.floor(rand() * max));
}

/** Cheapest assignment by trying every permutation. */
function bruteForce(cost: Float64Array, n: number): number {
  let best = Infinity;
  const used = new Array<boolean>(n).fill(false);
  const visit = (row: number, total: number) => {
    if (total >= best) return;
    if (row === n) {
      best = total;
      return;
    }
    for (let col = 0; col < n; col++) {
      if (used[col]) continue;
      used[col] = true;
      visit(row + 1, total + cost[row * n + col]);
      used[col] = false;
    }
  };
  visit(0, 0);
  return best;
}

describe('Assignment', () => {
  it.each([1, 2, 3, 4, 5, 6, 7])('finds the cheapest assignment for %i × %i', (n) => {
    for (let seed = 1; seed <= 20; seed++) {
      const cost = matrix(n, seed * 31 + n);
      const solver = new Assignment(n);
      const total = solver.solve(cost);
      expect(total).toBe(bruteForce(cost, n));
      // rowOfCol is a permutation with that cost
      expect(new Set(solver.rowOfCol).size).toBe(n);
      expect(Array.from(solver.rowOfCol).reduce((a, row, col) => a + cost[row * n + col], 0)).toBe(total);
    }
  });

  it('stops early only when the cost reaches the cutoff', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const n = 6;
      const cost = matrix(n, seed);
      const solver = new Assignment(n);
      const total = solver.solve(cost);
      expect(solver.solve(cost, total)).toBe(Infinity);
      expect(solver.solve(cost, total + 1)).toBe(total);
    }
  });

  it('has duals that add up to the cost and never exceed it', () => {
    const n = 7;
    const cost = matrix(n, 5);
    const solver = new Assignment(n);
    const total = solver.solve(cost);
    const rows = new Float64Array(n);
    const cols = new Float64Array(n);
    solver.copyDuals(rows, cols);
    expect(rows.reduce((a, b) => a + b, 0) + cols.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 9);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expect(rows[i] + cols[j]).toBeLessThanOrEqual(cost[i * n + j] + 1e-9);
  });

  it('re-solves after a few columns change, as a fresh solve would', () => {
    const n = 8;
    for (let seed = 1; seed <= 40; seed++) {
      const cost = matrix(n, seed);
      const solver = new Assignment(n);
      solver.solve(cost);
      const rows = new Float64Array(n);
      const cols = new Float64Array(n);
      solver.copyDuals(rows, cols);
      const matched = solver.rowOfCol.slice();

      const from = seed % 5;
      const to = from + 1 + (seed % 3);
      const changed = cost.slice();
      const rand = random(seed + 1000);
      for (let r = 0; r < n; r++) for (let c = from; c < to; c++) changed[r * n + c] = Math.floor(rand() * 100);

      const expected = new Assignment(n).solve(changed);
      expect(solver.resolve(changed, rows, cols, matched, from, to)).toBe(expected);
      expect(solver.resolve(changed, rows, cols, matched, from, to, expected)).toBe(Infinity);
      expect(solver.resolve(changed, rows, cols, matched, from, to, expected + 1)).toBe(expected);
    }
  });
});
