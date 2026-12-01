import { Injectable, signal } from '@angular/core';
import { Toast } from '@core/toast/toasts';

/**
 * What Pebble is saying right now: the toast in its speech bubble (pebble-speech.ts decides
 * which one and for how long). The companion host reads it to match Pebble's face to the tone.
 */
@Injectable({ providedIn: 'root' })
export class PebbleVoice {
  readonly line = signal<Toast | null>(null);
}
