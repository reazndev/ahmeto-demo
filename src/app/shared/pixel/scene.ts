import { PixelGrid } from './grid';
import { Palette } from './palette';

/** Anything a <app-pixel-canvas> can draw. Scenes own their state; the canvas only renders. */
export interface PixelScene {
  readonly palette: Palette;
  readonly grid: PixelGrid;
  /** Called when the available size (in cells) changes. Rebuild the grid here. */
  resize(cols: number, rows: number): void;
  /** Advance by dt seconds. Return true if the grid changed and needs a redraw. */
  update(dt: number): boolean;
  /** Jump to a finished, still state (used for prefers-reduced-motion). */
  finish(): void;
}
