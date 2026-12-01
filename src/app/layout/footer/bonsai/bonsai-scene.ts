import { PixelGrid, PixelScene, Rng, mulberry32, randomSeed, range } from '@shared/pixel';
import { BONSAI_PALETTE, BonsaiTree, SAKURA, generateBonsai } from './bonsai-tree';

interface Petal {
  x0: number;
  y: number;
  age: number;
  vx: number;
  vy: number;
  sway: number;
  freq: number;
  phase: number;
  color: number;
  cell: number;
  /** -1 / 1 while sliding off the pot towards that side, 0 while falling. */
  slide: number;
}

/** Petals start falling once this share of the canopy has grown. */
const FALL_AFTER = 0.35;
const MAX_FALLING = 32;
/** A column holds at most this many settled petals. */
const MAX_STACK = 2;
/** Cells per second a petal slides along the pot rim before dropping off. */
const SLIDE_SPEED = 7;

/**
 * Grows a seeded bonsai, then lets petals drift down to the floor. Petals that hit the pot slide
 * off its rim and keep falling; only the floor collects them.
 * The tree is generated once per size; per frame we only reveal cells whose time has come and
 * move a handful of petals.
 */
export class BonsaiScene implements PixelScene {
  readonly palette = BONSAI_PALETTE;
  grid = new PixelGrid(1, 1);

  private tree?: BonsaiTree;
  private base = new Uint8Array(0); // revealed tree + ground
  private layer = new Uint8Array(0); // what's drawn in base: 0 ground, 1 bark, 2 leaf
  private time = 0;
  private revealed = 0;
  private leavesRevealed = 0;

  private petals: Petal[] = [];
  private piles: number[][] = [];
  private settled: number[] = []; // columns, oldest first
  private spawnIn = 0;
  private readonly rng: Rng;

  private seed: number;
  private readonly growSeconds: number;
  private readonly center: number;

  constructor(options: { seed?: number; growSeconds?: number; center?: number } = {}) {
    this.seed = options.seed ?? randomSeed();
    this.growSeconds = options.growSeconds ?? 5;
    this.center = options.center ?? 0.5;
    this.rng = mulberry32(this.seed ^ 0x5bd1e995);
  }

  /** Throw the tree away and grow a new one from scratch. */
  regrow(seed = randomSeed()): void {
    this.seed = seed;
    this.time = 0;
    if (this.tree) this.resize(this.tree.cols, this.tree.rows);
  }

  resize(cols: number, rows: number): void {
    const tree = generateBonsai(cols, rows, this.seed, this.growSeconds, this.center);
    this.tree = tree;
    this.grid = new PixelGrid(cols, rows);
    this.base = tree.ground.slice();
    this.layer = new Uint8Array(cols * rows);
    this.revealed = 0;
    this.leavesRevealed = 0;
    this.petals = [];
    this.piles = Array.from({ length: cols }, () => []);
    this.settled = [];
    this.reveal();
    this.compose();
  }

  update(dt: number): boolean {
    this.time += dt;
    const grew = this.reveal();
    const moved = this.stepPetals(dt);
    if (grew || moved) this.compose();
    return grew || moved;
  }

  finish(): void {
    if (!this.tree) return;
    this.time = Infinity;
    this.reveal();
    this.petals = [];
    // A few petals already on the ground, so the still version doesn't look bare.
    for (let k = 0; k < this.tree.cols * 0.25; k++) {
      const leaf = this.tree.leaves[Math.floor(this.rng() * this.tree.leaves.length)];
      if (leaf !== undefined)
        this.land((leaf % this.tree.cols) + Math.round(range(this.rng, -6, 10)), this.petalColor());
    }
    this.compose();
  }

  /** Paint every cell whose growth time has passed. Leaves win over bark. */
  private reveal(): boolean {
    const tree = this.tree;
    if (!tree) return false;
    const start = this.revealed;
    while (this.revealed < tree.cells.length && tree.times[this.revealed] <= this.time) {
      const k = this.revealed++;
      const i = tree.cells[k];
      if (tree.layers[k] >= this.layer[i]) {
        this.base[i] = tree.colors[k];
        this.layer[i] = tree.layers[k];
      }
    }
    while (
      this.leavesRevealed < tree.leaves.length &&
      tree.leafTimes[this.leavesRevealed] <= this.time
    ) {
      this.leavesRevealed++;
    }
    return this.revealed !== start;
  }

  private stepPetals(dt: number): boolean {
    const tree = this.tree;
    if (!tree) return false;
    let changed = false;

    this.spawnIn -= dt;
    if (
      this.spawnIn <= 0 &&
      this.petals.length < MAX_FALLING &&
      this.leavesRevealed > tree.leaves.length * FALL_AFTER
    ) {
      this.spawnIn = range(this.rng, 0.26, 0.81);
      const leaf = tree.leaves[Math.floor(this.rng() * this.leavesRevealed)];
      this.petals.push({
        x0: (leaf % tree.cols) + 0.5,
        y: Math.floor(leaf / tree.cols) + 1,
        age: 0,
        vx: range(this.rng, -0.2, 1.4), // a light breeze to the right
        vy: range(this.rng, 2.2, 4),
        sway: range(this.rng, 0.6, 1.6),
        freq: range(this.rng, 1.4, 2.6),
        phase: this.rng() * Math.PI * 2,
        color: this.petalColor(),
        cell: -1,
        slide: 0,
      });
    }

    this.petals = this.petals.filter((p) => {
      if (p.slide) {
        // Drift and sway pause while sliding; x0 carries the petal along the rim.
        p.x0 += p.slide * SLIDE_SPEED * dt;
      } else {
        p.age += dt;
        p.y += p.vy * dt;
      }
      const x = p.x0 + p.vx * p.age + Math.sin(p.age * p.freq + p.phase) * p.sway;
      const col = Math.floor(x);
      if (col < 0 || col >= tree.cols) {
        changed = true;
        return false;
      }
      if (p.slide && this.isFloor(col)) {
        // Off the edge: fall again, drifting outwards without swaying back over the rim.
        this.drift(p, x, p.slide * 1.2);
        p.slide = 0;
      } else if (p.slide) {
        p.y = tree.surface[col];
      } else if (p.y >= this.restRow(col)) {
        if (this.isFloor(col)) {
          this.land(col, p.color);
          changed = true;
          return false;
        }
        const edge = this.nearestFloor(col);
        if (p.y > tree.surface[col] + 0.5) {
          // Drifted into the side of the pot: nudge it back out instead of onto the rim.
          this.drift(p, edge + 0.5, edge < col ? -0.6 : 0.6);
        } else {
          p.y = tree.surface[col];
          p.slide = edge < col ? -1 : 1;
        }
      }
      const cell = Math.floor(p.y) * tree.cols + col;
      if (cell !== p.cell) {
        p.cell = cell;
        changed = true;
      }
      return true;
    });
    return changed;
  }

  /** Continue falling from x with a steady sideways speed and no sway. */
  private drift(p: Petal, x: number, vx: number): void {
    p.vx = vx;
    p.sway = 0;
    p.x0 = x - vx * p.age;
  }

  /** True where the column's surface is the floor (not the pot or soil). */
  private isFloor(col: number): boolean {
    const tree = this.tree!;
    return tree.surface[col] >= tree.rows - 1;
  }

  /** The closest floor column, for petals that land on the pot. */
  private nearestFloor(col: number): number {
    const cols = this.tree!.cols;
    for (let d = 1; d < cols; d++) {
      if (col - d >= 0 && this.isFloor(col - d)) return col - d;
      if (col + d < cols && this.isFloor(col + d)) return col + d;
    }
    return col;
  }

  /** The row a petal in this column settles on (top of the pile). */
  private restRow(col: number): number {
    return this.tree!.surface[col] - this.piles[col].length;
  }

  /** Settle a petal, sliding it off taller neighbours like sand. Oldest petals fade first. */
  private land(col: number, color: number): void {
    const cols = this.tree!.cols;
    if (col < 0 || col >= cols) return;
    if (!this.isFloor(col)) col = this.nearestFloor(col);
    const rest = (c: number) =>
      c >= 0 && c < cols && this.isFloor(c) ? this.restRow(c) : -Infinity;
    for (let k = 0; k < 3; k++) {
      const here = this.restRow(col);
      const left = rest(col - 1);
      const right = rest(col + 1);
      if (left > here && left >= right) col--;
      else if (right > here) col++;
      else break;
    }
    if (this.piles[col].length >= MAX_STACK) return;
    this.piles[col].push(color);
    this.settled.push(col);
    if (this.settled.length > cols * 0.6) this.piles[this.settled.shift()!].shift();
  }

  private petalColor(): number {
    return SAKURA + 2 + Math.floor(this.rng() * 3);
  }

  private compose(): void {
    const tree = this.tree;
    if (!tree) return;
    const cells = this.grid.cells;
    cells.set(this.base);
    for (let col = 0; col < tree.cols; col++) {
      const pile = this.piles[col];
      for (let k = 0; k < pile.length; k++) {
        const row = tree.surface[col] - k;
        if (row >= 0) cells[row * tree.cols + col] = pile[k];
      }
    }
    for (const p of this.petals) if (p.cell >= 0) cells[p.cell] = p.color;
  }
}
