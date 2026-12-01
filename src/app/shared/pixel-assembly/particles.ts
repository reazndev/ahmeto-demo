import { Rng } from '@shared/pixel';

/** Pixels dissolve in at the centre over this long... */
export const APPEAR = 0.12;
/** ...all of them sit there for this long... */
const HOLD = 0.03;
/** ...then leave over this window (the far ones last)... */
const SPREAD = 0.12;
/** ...each taking this long to reach its place. */
const TRAVEL = 0.26;
export const TOTAL = APPEAR + HOLD + SPREAD + TRAVEL;
/** On a page switch pixels are already on screen: they just leave over this window... */
const MORPH_SPREAD = 0.08;
/** ...and take this long, so a switch is quicker than a first load. */
export const MORPH_TOTAL = MORPH_SPREAD + TRAVEL;
/** How tightly the cluster gathers, as a share of the smaller viewport side. */
const CLUSTER = 0.07;
/**
 * Each pixel flies a quadratic Bézier whose control point sits off the straight line by this
 * share of the distance, to a random side. Kept small and mixed on purpose: big bends all to one
 * side make the whole page read as one rotating whirlpool.
 */
const BEND_MIN = 0.05;
const BEND_MAX = 0.15;
const randomBend = (rng: Rng) =>
  (rng() < 0.5 ? -1 : 1) * (BEND_MIN + rng() * (BEND_MAX - BEND_MIN));

export interface View {
  width: number;
  height: number;
}

/**
 * Starts gently, arrives at full speed: 2t² - t³ (slope 0 at the start, 1 at the end). An ease-out
 * would crawl through the last few cells, which reads as the page hanging before it's done.
 */
const easeIn = (t: number) => t * t * (2 - t);

/**
 * Where each pixel starts (viewport coordinates) and when it appears and leaves. Indexed like
 * whatever it belongs to (a list of DOM pixels, or the cells of a live canvas).
 */
export class Timetable {
  private readonly sx: Float32Array;
  private readonly sy: Float32Array;
  private readonly appear: Float32Array;
  private readonly depart: Float32Array;
  private readonly bend: Float32Array;

  constructor(readonly n: number) {
    this.sx = new Float32Array(n);
    this.sy = new Float32Array(n);
    this.appear = new Float32Array(n);
    this.depart = new Float32Array(n);
    this.bend = new Float32Array(n);
  }

  /** First load: pixel i dissolves in at the centre, then flies to (tx, ty). */
  plan(i: number, rng: Rng, tx: number, ty: number, view: View): void {
    // Gaussian cluster (Box-Muller), so it reads as a dense core with a soft edge.
    const radius =
      Math.sqrt(-2 * Math.log(1 - rng())) * Math.min(view.width, view.height) * CLUSTER;
    const angle = rng() * Math.PI * 2;
    this.sx[i] = view.width / 2 + Math.cos(angle) * radius;
    this.sy[i] = view.height / 2 + Math.sin(angle) * radius;
    this.appear[i] = rng() * APPEAR;
    // Pixels headed far away leave last, so the page unfolds from the centre outwards.
    const reach = Math.hypot(view.width, view.height) / 2;
    const far = Math.min(1, Math.hypot(tx - view.width / 2, ty - view.height / 2) / reach);
    this.depart[i] = APPEAR + HOLD + (0.6 * far + 0.4 * rng()) * SPREAD;
    this.bend[i] = randomBend(rng);
  }

  /** Page switch: pixel i is already showing at (fx, fy) and moves from there. */
  planFrom(i: number, rng: Rng, fx: number, fy: number): void {
    this.sx[i] = fx;
    this.sy[i] = fy;
    this.appear[i] = 0;
    this.depart[i] = rng() * MORPH_SPREAD;
    this.bend[i] = randomBend(rng);
  }

  arrived(i: number, t: number): boolean {
    return t >= this.depart[i] + TRAVEL;
  }

  /**
   * Where pixel i is at time t, given its target (viewport coordinates): on a quadratic Bézier
   * from its start to the target, bent sideways (see BEND_MIN / BEND_MAX). Snapped to `step` as seen from the target, so pixels hop grid step by grid step and land
   * exactly. Returns false while it hasn't appeared yet.
   */
  locate(
    i: number,
    t: number,
    tx: number,
    ty: number,
    step: number,
    out: { x: number; y: number },
  ): boolean {
    if (t < this.appear[i]) return false;
    const e = easeIn(Math.min(1, Math.max(0, (t - this.depart[i]) / TRAVEL)));
    const sx = this.sx[i];
    const sy = this.sy[i];
    // Control point: the midpoint, pushed off the line along its perpendicular (-dy, dx).
    const bend = this.bend[i];
    const qx = (sx + tx) / 2 - (ty - sy) * bend;
    const qy = (sy + ty) / 2 + (tx - sx) * bend;
    const u = 1 - e;
    const x = u * u * sx + 2 * u * e * qx + e * e * tx;
    const y = u * u * sy + 2 * u * e * qy + e * e * ty;
    out.x = tx + Math.round((x - tx) / step) * step;
    out.y = ty + Math.round((y - ty) / step) * step;
    return true;
  }
}

/** Fixed pixels sampled from the DOM, in document coordinates. */
export interface Particles {
  readonly n: number;
  readonly x: Int32Array;
  readonly y: Int32Array;
  /** Side of the square drawn, and the grid it moves on, in CSS pixels. */
  readonly size: Uint8Array;
  readonly step: Uint8Array;
  readonly color: Uint32Array;
  readonly time: Timetable;
}

/** Collects pixels while sampling, then freezes them into typed arrays (timetable unplanned). */
export class ParticleBuilder {
  private x: number[] = [];
  private y: number[] = [];
  private size: number[] = [];
  private step: number[] = [];
  private color: number[] = [];

  get length(): number {
    return this.x.length;
  }

  push(x: number, y: number, size: number, step: number, color: number): void {
    this.x.push(x);
    this.y.push(y);
    this.size.push(size);
    this.step.push(step);
    this.color.push(color);
  }

  clear(): void {
    this.x = [];
    this.y = [];
    this.size = [];
    this.step = [];
    this.color = [];
  }

  build(): Particles {
    const n = this.length;
    return {
      n,
      x: Int32Array.from(this.x),
      y: Int32Array.from(this.y),
      size: Uint8Array.from(this.size),
      step: Uint8Array.from(this.step),
      color: Uint32Array.from(this.color),
      time: new Timetable(n),
    };
  }
}

/** Fill a size x size square at (x, y), clipped to the buffer. */
export function plot(
  pixels: Uint32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  size: number,
  rgba: number,
): void {
  if (x + size <= 0 || y + size <= 0 || x >= width || y >= height) return;
  const x0 = Math.max(0, x);
  const x1 = Math.min(width, x + size);
  const y1 = Math.min(height, y + size);
  for (let py = Math.max(0, y); py < y1; py++) pixels.fill(rgba, py * width + x0, py * width + x1);
}
