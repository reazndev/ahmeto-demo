import { Rng, bayer, hashString, mulberry32 } from '@shared/pixel';
import { ArtScene, Hue, POP, rampPalette } from './art-scene';

interface Sample {
  /** Normalized feature (e.g. median_income) in [0, 1]. */
  u: number;
  /** Normalized target (e.g. median_house_value) in [0, 1]. */
  v: number;
  /** Phase offset for subtle shimmer. */
  phase: number;
}

/**
 * A California housing regression plot: dotted coordinate grid, scattered housing samples and a
 * regression line that gently settles onto the least-squares fit
 * while a faint sweep cursor shows residuals. Hover energizes the fit sweep.
 */
export class RegressionScene extends ArtScene {
  readonly palette;
  private readonly seed: number;
  private samples: Sample[] = [];
  private slope = 0.68;
  private intercept = 0.16;
  private scanPhase = 0;

  constructor(seed: string, hue: Hue = 'green', pop: Hue | string = '--ink') {
    super();
    this.seed = hashString(seed);
    this.palette = rampPalette(hue, pop);
  }

  protected override build(): void {
    const rng: Rng = mulberry32(this.seed ^ (this.cols * 73856093) ^ (this.rows * 19349663));
    const plotW = Math.max(8, this.cols - 8);
    const plotH = Math.max(8, this.rows - 6);
    const count = Math.max(18, Math.min(72, Math.floor((plotW * plotH) / 60)));

    this.samples = [];
    for (let i = 0; i < count; i++) {
      const u = 0.05 + rng() * 0.9;
      // Approximate normal scatter around a positive linear trend (~0.69 correlation).
      const spread = (rng() + rng() + rng() - 1.5) * 0.22;
      // Occasional top-capped points reminiscent of California's $500k housing ceiling.
      const capped = u > 0.62 && rng() < 0.14;
      const v = capped ? 0.92 + rng() * 0.04 : Math.max(0.06, Math.min(0.95, 0.16 + 0.72 * u + spread));
      this.samples.push({ u, v, phase: rng() * Math.PI * 2 });
    }

    // Compute exact ordinary least squares (OLS) fit for the generated sample cloud.
    let sumU = 0;
    let sumV = 0;
    for (const s of this.samples) {
      sumU += s.u;
      sumV += s.v;
    }
    const meanU = sumU / count;
    const meanV = sumV / count;
    let num = 0;
    let den = 0;
    for (const s of this.samples) {
      const du = s.u - meanU;
      num += du * (s.v - meanV);
      den += du * du;
    }
    this.slope = den > 1e-6 ? num / den : 0.7;
    this.intercept = meanV - this.slope * meanU;
    this.scanPhase = 0;
  }

  protected override step(dt: number): boolean {
    this.scanPhase += dt * (0.28 + this.energy * 0.32);
    this.draw();
    return true;
  }

  override finish(): void {
    this.scanPhase = 0.42;
    super.finish();
  }

  protected draw(): void {
    const { cols, rows, time, energy } = this;
    const grid = this.grid;
    grid.cells.fill(0);

    const left = Math.max(3, Math.min(6, Math.floor(cols * 0.05)));
    const right = cols - 3;
    const top = 2;
    const bottom = rows - Math.max(3, Math.min(5, Math.floor(rows * 0.12)));
    const plotW = Math.max(1, right - left);
    const plotH = Math.max(1, bottom - top);
    const large = cols >= 90 && rows >= 44;

    const toX = (u: number) => Math.round(left + 1 + u * (plotW - 2));
    const toY = (v: number) => Math.round(bottom - 1 - v * (plotH - 2));

    // Animated fit: smoothly settles onto the OLS line with a gentle gradient-descent oscillation.
    const cycle = (time * 0.22) % 1;
    const settle = Math.exp(-cycle * 4.2);
    const wobbleAmp = (0.015 + energy * 0.03) * Math.sin(time * 1.4) + 0.06 * settle * Math.cos(time * 2.2);
    const curSlope = this.slope + wobbleAmp;
    const curIntercept = this.intercept - wobbleAmp * 0.5;
    const lineV = (u: number) => curIntercept + curSlope * u;

    // 1. Subtle dithered coordinate grid.
    const stepX = Math.max(6, Math.round(plotW / (large ? 8 : 5)));
    const stepY = Math.max(5, Math.round(plotH / (large ? 5 : 4)));
    for (let x = left + stepX; x < right; x += stepX) {
      for (let y = top + 1; y < bottom; y += 2) {
        grid.set(x, y, 1);
      }
    }
    for (let y = bottom - stepY; y > top; y -= stepY) {
      for (let x = left + 1; x < right; x += 2) {
        grid.set(x, y, 1);
      }
    }

    // 3. Axes with tick marks.
    for (let y = top; y <= bottom; y++) grid.set(left, y, 2);
    for (let x = left; x <= right; x++) grid.set(x, bottom, 2);
    for (let x = left + stepX; x < right; x += stepX) grid.set(x, bottom + 1, 3);
    for (let y = bottom - stepY; y > top; y -= stepY) grid.set(left - 1, y, 3);
    // Tiny axis tips.
    grid.set(left, top, 3);
    grid.set(right, bottom, 3);

    // 4. Evaluation sweep cursor across the dataset.
    const scanU = ((this.scanPhase + time * 0.08) % 1.24) - 0.12;
    const scanWindow = 0.11 + energy * 0.08;
    const scanX = toX(Math.max(0, Math.min(1, scanU)));
    if (scanU >= 0 && scanU <= 1) {
      for (let y = top + 1; y < bottom; y++) {
        if (bayer(scanX, y) < 0.2 + energy * 0.25) {
          grid.set(scanX, y, Math.max(grid.get(scanX, y), 1));
        }
      }
    }

    // 5. Residual error ticks for samples near the sweep cursor.
    for (const s of this.samples) {
      const distU = Math.abs(s.u - scanU);
      if (distU > scanWindow) continue;
      const px = toX(s.u);
      const py = toY(s.v);
      const ly = Math.max(top + 1, Math.min(bottom - 1, toY(lineV(s.u))));
      const y0 = Math.min(py, ly);
      const y1 = Math.max(py, ly);
      for (let y = y0; y <= y1; y += 2) grid.set(px, y, 2);
    }

    // 6. Fitted regression line.
    let prevY = -1;
    for (let x = left + 1; x < right; x++) {
      const u = (x - (left + 1)) / Math.max(1, plotW - 2);
      const y = toY(lineV(u));
      if (y < top + 1 || y > bottom - 1) {
        prevY = -1;
        continue;
      }
      grid.set(x, y, 5);
      if (large && y - 1 > top) grid.set(x, y - 1, 4);
      // Connect vertical gaps if slope is steep.
      if (prevY >= 0 && Math.abs(y - prevY) > 1) {
        const step = y > prevY ? 1 : -1;
        for (let my = prevY + step; my !== y; my += step) {
          if (my > top && my < bottom) grid.set(x, my, 4);
        }
      }
      prevY = y;
    }

    // 7. Housing sample scatter points.
    for (const s of this.samples) {
      const px = toX(s.u);
      const py = toY(s.v);
      const distU = Math.abs(s.u - scanU);
      const active = distU < scanWindow * 0.55;
      const color = active ? 4 : 3;

      grid.set(px, py, color);
      if (large) {
        if (px + 1 < right) grid.set(px + 1, py, color);
        if (py - 1 > top) grid.set(px, py - 1, color);
      }
    }

    // 8. Highlight cursor intersection on the regression line.
    if (scanU >= 0 && scanU <= 1) {
      const ly = toY(lineV(scanU));
      if (ly > top && ly < bottom) {
        grid.set(scanX, ly, POP);
      }
    }
  }
}
