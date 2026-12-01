import { DOCUMENT, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const GLYPHS = '!<>-_\\/[]{}=+*^?#01';
const FRAME_MS = 40;

/**
 * Marks an inline word as playful: while it is hovered (or briefly after a tap) the host gets
 * `data-fx-active`, which CSS in styles/_text-fx.scss and the pixel icons inside react to.
 *
 *   <span appTextFx="scramble">cybersecurity<app-pixel-lock /></span>
 *
 * With `scramble`, the host's first text node (icons inside are left alone) turns into glyphs
 * that resolve left to right, like a decrypt. Mono type keeps the width stable while it runs.
 * Nothing moves with prefers-reduced-motion.
 */
@Directive({
  selector: '[appTextFx]',
  host: {
    class: 'fx',
    '(pointerenter)': 'onEnter($event)',
    '(pointerleave)': 'onLeave($event)',
    '(pointerdown)': 'onDown($event)',
  },
})
export class TextFx {
  readonly effect = input<'' | 'scramble'>('', { alias: 'appTextFx' });

  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private text: Text | null = null;
  private original = '';
  private frame: ReturnType<typeof setInterval> | undefined;
  private tapTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected onEnter(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.activate();
  }

  protected onLeave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.deactivate();
  }

  /** Touch has no hover: a tap plays the effect and holds it for a moment. */
  protected onDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.activate();
    clearTimeout(this.tapTimer);
    this.tapTimer = setTimeout(() => this.deactivate(), 1400);
  }

  private activate(): void {
    if (this.host.hasAttribute('data-fx-active')) return;
    this.host.setAttribute('data-fx-active', '');
    const reduced = this.doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.effect() && !reduced) this.play();
  }

  private deactivate(): void {
    this.host.removeAttribute('data-fx-active');
  }

  private play(): void {
    this.text ??= [...this.host.childNodes].find((n): n is Text => n instanceof Text && !!n.data.trim()) ?? null;
    if (!this.text) return;
    this.stop();
    this.original ||= this.text.data;

    const node = this.text;
    const source = this.original;
    const frames = source.length + 6;
    let i = 0;

    this.frame = setInterval(() => {
      i++;
      if (i >= frames) return this.stop();
      node.data = [...source]
        .map((ch, k) =>
          ch === ' ' || k < i - 6 ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        )
        .join('');
    }, FRAME_MS);
  }

  private stop(): void {
    clearInterval(this.frame);
    this.frame = undefined;
    if (this.text && this.original) this.text.data = this.original;
  }
}
