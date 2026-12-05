/**
 * Minimum-cost assignment of n rows to n columns (the Hungarian algorithm, O(n³)).
 *
 * Built for the planner's inner loop: the buffers are reused between calls, and a call can stop early
 * once the cost is certain to reach `cutoff`. After each row the algorithm holds the cheapest assignment
 * of the rows seen so far; with costs of 0 or more that is a lower bound on the final cost, so the search
 * can give up as soon as it reaches the cutoff.
 *
 * Costs must be finite and at least 0. Integer costs below 2^53 give exact results.
 */
export class Assignment {
  readonly n: number;
  /** After a successful `solve`: `rowOfCol[j]` is the row assigned to column j. */
  readonly rowOfCol: Int32Array;
  private readonly u: Float64Array;
  private readonly v: Float64Array;
  private readonly minv: Float64Array;
  private readonly p: Int32Array;
  private readonly way: Int32Array;
  private readonly used: Uint8Array;

  constructor(n: number) {
    this.n = n;
    this.rowOfCol = new Int32Array(n);
    this.u = new Float64Array(n + 1);
    this.v = new Float64Array(n + 1);
    this.minv = new Float64Array(n + 1);
    this.p = new Int32Array(n + 1);
    this.way = new Int32Array(n + 1);
    this.used = new Uint8Array(n + 1);
  }

  /** After a full `solve`: the dual value of column j (with the row values, a certificate of optimality). */
  colPotential(j: number): number {
    return this.v[j + 1];
  }

  /**
   * After a full `solve`: copies the dual values (0-indexed). They satisfy rows[i] + cols[j] <= cost[i][j]
   * and add up to the minimum cost, so with changed costs in a few columns, recomputing just those
   * columns' values gives a lower bound on the new minimum without solving again.
   */
  copyDuals(rows: Float64Array, cols: Float64Array): void {
    for (let i = 0; i < this.n; i++) {
      rows[i] = this.u[i + 1];
      cols[i] = this.v[i + 1];
    }
  }

  /**
   * Solves for the row-major `cost` matrix (`cost[row * n + col]`). Returns the minimum total cost, or
   * `Infinity` when it is certain to be at least `cutoff` (then `rowOfCol` is not valid).
   */
  solve(cost: Float64Array, cutoff = Infinity): number {
    const { n, u, v, p } = this;
    u.fill(0);
    v.fill(0);
    p.fill(0);
    for (let i = 1; i <= n; i++) {
      this.augment(cost, i);
      if (cutoff !== Infinity) {
        // the cheapest assignment of rows 1..i: a lower bound on the final cost
        let partial = 0;
        for (let j = 1; j <= n; j++) if (p[j] !== 0) partial += cost[(p[j] - 1) * n + j - 1];
        if (partial >= cutoff) return Infinity;
      }
    }
    return this.finish(cost);
  }

  /**
   * Solves again after only the columns `from` to `to` (exclusive) changed, starting from an earlier
   * solution of the same size: its duals (`rows`, `cols`) and `rowOfCol`. Re-assigns just the rows that
   * were on the changed columns, so it costs O(k·n²) for k changed columns instead of O(n³). Returns the
   * minimum cost, or `Infinity` when it is certain to be at least `cutoff`.
   */
  resolve(
    cost: Float64Array,
    rows: Float64Array,
    cols: Float64Array,
    rowOfCol: Int32Array,
    from: number,
    to: number,
    cutoff = Infinity,
  ): number {
    const { n, u, v, p } = this;
    u[0] = 0;
    v[0] = 0;
    p[0] = 0;
    for (let i = 0; i < n; i++) u[i + 1] = rows[i];
    let bound = 0;
    for (let i = 1; i <= n; i++) bound += u[i];
    for (let j = 0; j < n; j++) {
      if (j >= from && j < to) {
        // the cheapest value that keeps the duals feasible for the new costs
        let low = Infinity;
        for (let i = 0; i < n; i++) {
          const c = cost[i * n + j] - u[i + 1];
          if (c < low) low = c;
        }
        v[j + 1] = low;
        p[j + 1] = 0;
      } else {
        v[j + 1] = cols[j];
        p[j + 1] = rowOfCol[j] + 1;
      }
      bound += v[j + 1];
    }
    // the duals stay feasible throughout, so their sum is a lower bound on the final cost
    if (bound >= cutoff) return Infinity;
    for (let j = from; j < to; j++) {
      this.augment(cost, rowOfCol[j] + 1);
      if (cutoff !== Infinity) {
        let sum = 0;
        for (let k = 1; k <= n; k++) sum += u[k] + v[k];
        if (sum >= cutoff) return Infinity;
      }
    }
    return this.finish(cost);
  }

  /** Adds row i to the assignment along a shortest augmenting path, keeping the duals feasible. */
  private augment(cost: Float64Array, i: number): void {
    const { n, u, v, minv, p, way, used } = this;
    p[0] = i;
    let j0 = 0;
    minv.fill(Infinity);
    used.fill(0);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      const row = (i0 - 1) * n - 1;
      const ui0 = u[i0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[row + j] - ui0 - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }

  private finish(cost: Float64Array): number {
    const { n, p } = this;
    let total = 0;
    for (let j = 1; j <= n; j++) {
      this.rowOfCol[j - 1] = p[j] - 1;
      total += cost[(p[j] - 1) * n + j - 1];
    }
    return total;
  }
}
