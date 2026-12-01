// A mood laid over whatever the section state is doing, while Pebble is saying something
// (a toast): happy for good news, worried for a warning, crying for bad news.
import { CompanionPose } from './companion-pose';

export type CompanionMood = 'happy' | 'worried' | 'sad';

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Fades the mood in over its first few frames, so the body does not snap. */
const fadeIn = (t: number) => clamp01(t / 0.25);

/** Change `pose` in place to show `mood`, `t` seconds after it started. */
export function applyMood(pose: CompanionPose, mood: CompanionMood, t: number): void {
  const k = fadeIn(t);
  switch (mood) {
    case 'happy': {
      pose.eyes = 'happy';
      // One little hop with a sparkle burst, then a content bounce of the leaf.
      const hop = clamp01(t / 0.5);
      if (hop < 1) {
        pose.lift += 0.1 * 4 * hop * (1 - hop);
        pose.shadow = Math.max(pose.shadow, clamp01(4 * hop * (1 - hop)));
      }
      if (t < 1.1) pose.sparkle = t / 1.1;
      pose.leafAngle += 0.18 * Math.sin(t * TAU * 1.2) * k;
      break;
    }
    case 'worried': {
      pose.eyes = 'sad';
      // Leaf droops, and Pebble shifts from side to side a little.
      pose.leafAngle += (0.15 - pose.leafAngle) * k;
      pose.roll += 0.05 * Math.sin(t * TAU * 0.6) * k;
      pose.held.gaze = [0, 0.3];
      break;
    }
    case 'sad': {
      // Droopy eyes with tears running down from their outer corners.
      pose.eyes = 'sad';
      pose.leafAngle += (-0.15 - pose.leafAngle) * k;
      pose.pitch += 0.08 * k;
      // Small sobs: a quick squash now and then.
      const sob = Math.max(0, Math.sin(t * TAU * 1.6));
      pose.stretch *= 1 - 0.025 * sob * sob * k;
      pose.held.gaze = [0, 0.4];
      pose.held.tears = t;
      break;
    }
  }
}
