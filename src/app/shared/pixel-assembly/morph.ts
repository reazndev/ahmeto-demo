import { Rng } from '@shared/pixel';
import { Timetable } from './particles';

/** A pixel of the new page, waiting to learn where it comes from. Viewport coordinates. */
export interface Slot {
  time: Timetable;
  i: number;
  x: number;
  y: number;
  step: number;
  color: number;
}

/** A pixel of the old page, where it was on screen. */
export interface Origin {
  x: number;
  y: number;
  size: number;
  color: number;
}

/** An old pixel nobody on the new page came from: it flies to `to` and merges into it. */
export interface Stray {
  from: Origin;
  to: Slot;
}

const reading = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.y - b.y || a.x - b.x;

/** Indices of each colour, in reading order (the list must already be sorted). */
function byColor(list: readonly { color: number }[]): Map<number, number[]> {
  const groups = new Map<number, number[]>();
  list.forEach((item, k) => {
    const group = groups.get(item.color);
    if (group) group.push(k);
    else groups.set(item.color, [k]);
  });
  return groups;
}

/** Index k of `from` items mapped proportionally onto `to` items. */
const scale = (k: number, from: number, to: number) =>
  Math.min(to - 1, Math.floor((k * to) / from));

/**
 * Page switch: give every new pixel an old pixel to start from, so the old page rearranges itself
 * into the new one instead of vanishing.
 *
 * Pixels pair up by colour, in reading order: the n-th ink pixel of the new page comes from the
 * proportionally same ink pixel of the old one, so text flows into text and keys into keys.
 * A colour the old page didn't have takes old pixels by overall reading position instead.
 * Old pixels left over (the old page had more of that colour) fly along to a matching new pixel
 * and merge into it, so nothing just disappears.
 *
 * Plans every slot's timetable; returns the leftovers. Both lists must be non-empty.
 */
export function match(slots: Slot[], origins: Origin[], rng: Rng): Stray[] {
  slots.sort(reading);
  origins.sort(reading);
  const slotGroups = byColor(slots);
  const originGroups = byColor(origins);
  const used = new Uint8Array(origins.length);

  for (const [color, group] of slotGroups) {
    const pool = originGroups.get(color);
    group.forEach((k, j) => {
      const o = pool
        ? pool[scale(j, group.length, pool.length)]
        : scale(k, slots.length, origins.length);
      used[o] = 1;
      const slot = slots[k];
      slot.time.planFrom(slot.i, rng, origins[o].x, origins[o].y);
    });
  }

  const strays: Stray[] = [];
  for (const [color, group] of originGroups) {
    const pool = slotGroups.get(color);
    group.forEach((k, j) => {
      if (used[k]) return;
      const to = pool
        ? pool[scale(j, group.length, pool.length)]
        : scale(k, origins.length, slots.length);
      strays.push({ from: origins[k], to: slots[to] });
    });
  }
  return strays;
}
