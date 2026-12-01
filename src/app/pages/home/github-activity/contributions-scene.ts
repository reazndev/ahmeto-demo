import { Palette, PixelGrid, PixelScene } from '@shared/pixel';

export interface ContributionDay {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  count: number;
  /** GitHub's 0–4 intensity bucket. */
  level: number;
}

/** A day block is 2×2 cells, one gap cell between blocks: one week column is 3 cells wide. */
export const PITCH = 3;
/** Inset of the grid in cells (none: the grid runs edge to edge). */
export const MARGIN = 0;
/** Rows of the canvas: 7 days plus the margin, minus the trailing gap. */
export const ROWS = MARGIN * 2 + 7 * PITCH - 1;

const EMPTY = 1;
const LEVELS = [EMPTY, 2, 3, 4, 5];
/** Seconds between two neighbouring diagonals of the reveal sweep. */
const STEP = 0.012;

/**
 * GitHub contribution calendar on the page grid: Monday-first rows, one column per week,
 * newest week on the right. Only as many weeks as fit are shown.
 *
 * Days with no contributions are not drawn at all; the greens light up in a diagonal sweep the first time the grid is
 * on screen. Each 2×2 block is shown as one solid square (the component masks the canvas per
 * day instead of per cell).
 */
export class ContributionsScene implements PixelScene {
  readonly palette: Palette = [
    'transparent',
    '--line',
    '--green-1',
    '--green-2',
    '--acc',
    '--green-4',
  ];
  grid = new PixelGrid(1, ROWS);

  /** Week columns, oldest first; each holds 7 slots (Mon..Sun), null outside the data. */
  private weeks: (ContributionDay | null)[][] = [];
  /** Index into `weeks` of the first visible column. */
  private first = 0;
  private visible = 0;
  private time = 0;
  private done = false;
  private dirty = true;

  setDays(days: ContributionDay[]): void {
    this.weeks = toWeeks(days);
    this.time = 0;
    this.done = false;
    this.layout();
  }

  /** Visible week columns and their days, oldest first (for month labels and hit testing). */
  get visibleWeeks(): (ContributionDay | null)[][] {
    return this.weeks.slice(this.first, this.first + this.visible);
  }

  /** Day under a point given in cells, or null. */
  dayAt(x: number, y: number): { week: number; day: number; data: ContributionDay } | null {
    const week = Math.floor((x - MARGIN + 0.5) / PITCH);
    const day = Math.floor((y - MARGIN + 0.5) / PITCH);
    if (week < 0 || week >= this.visible || day < 0 || day > 6) return null;
    const data = this.weeks[this.first + week]?.[day];
    return data && data.count > 0 ? { week, day, data } : null;
  }

  resize(cols: number, rows: number): void {
    this.grid = new PixelGrid(cols, rows);
    this.layout();
  }

  update(dt: number): boolean {
    if (!this.done && this.weeks.length) {
      this.time += dt;
      this.done = this.time > (this.visible + 7) * STEP + 0.1;
      this.dirty = true;
    }
    if (!this.dirty) return false;
    this.paint();
    return true;
  }

  finish(): void {
    this.done = true;
    this.paint();
  }

  private layout(): void {
    const fit = Math.max(0, Math.floor((this.grid.cols - MARGIN * 2 + 1) / PITCH));
    this.visible = Math.min(fit, this.weeks.length || fit);
    this.first = Math.max(0, this.weeks.length - this.visible);
    this.paint();
  }

  private paint(): void {
    const { grid } = this;
    grid.cells.fill(0);
    const placeholder = !this.weeks.length;

    for (let w = 0; w < this.visible; w++) {
      for (let d = 0; d < 7; d++) {
        const day = placeholder ? null : this.weeks[this.first + w][d];
        // Days with no activity are left out entirely (no dot, no hover).
        if (!placeholder && (!day || day.count === 0)) continue;
        const lit = this.done || this.time >= (w + d) * STEP;
        const color = day && lit ? LEVELS[Math.min(4, day.level)] : EMPTY;
        const x = MARGIN + w * PITCH;
        const y = MARGIN + d * PITCH;
        grid.set(x, y, color);
        grid.set(x + 1, y, color);
        grid.set(x, y + 1, color);
        grid.set(x + 1, y + 1, color);
      }
    }

    this.dirty = false;
  }
}

/** Group days into Monday-first week columns. */
function toWeeks(days: ContributionDay[]): (ContributionDay | null)[][] {
  const weeks: (ContributionDay | null)[][] = [];
  let week: (ContributionDay | null)[] | null = null;
  for (const day of days) {
    const slot = (new Date(`${day.date}T00:00:00`).getDay() + 6) % 7;
    if (!week || slot === 0) {
      week = new Array(7).fill(null);
      weeks.push(week);
    }
    week[slot] = day;
  }
  return weeks;
}
