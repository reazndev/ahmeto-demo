import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ElementRef,
  EmbeddedViewRef,
  TemplateRef,
  ViewContainerRef,
  inject,
  input,
  signal,
} from '@angular/core';

let nextId = 0;
/** Only one card is open at a time: opening another closes this one right away. */
let active: HoverCardTrigger | null = null;

const GAP = 8; // between trigger and card
const MARGIN = 16; // minimum distance to the viewport edge
const EXIT_MS = 100; // keep in sync with the hc-out animation in styles/_hover-card.scss

/**
 * Shows a card (any template, usually an <app-hover-card>) next to an element on hover, like a
 * profile preview on hovering a username.
 *
 *   I chose <span [appHoverCard]="ims">IMS</span> …
 *   <ng-template #ims><app-hover-card>…</app-hover-card></ng-template>
 *
 * - Mouse: opens after `openDelay`, stays open while the pointer is on the trigger or the card.
 * - Keyboard: opens when the trigger gets keyboard focus, Escape closes it.
 * - Touch: the first tap opens the card (and holds back a link), a tap elsewhere closes it.
 *
 * The card is rendered into a fixed layer on <body>, so overflow and stacking contexts around
 * the trigger can't clip it. It sits below the trigger and flips above when there's no room.
 */
@Directive({
  selector: '[appHoverCard]',
  host: {
    class: 'hc-trigger',
    '[class.hc-trigger--open]': 'isOpen()',
    '[attr.aria-describedby]': 'isOpen() ? id : null',
    '(pointerenter)': 'onPointerEnter($event)',
    '(pointerleave)': 'onPointerLeave($event)',
    '(pointerdown)': 'lastPointer = $event.pointerType',
    '(click)': 'onClick($event)',
    '(focus)': 'onFocus()',
    '(blur)': 'onBlur($event)',
  },
})
export class HoverCardTrigger {
  readonly card = input.required<TemplateRef<unknown>>({ alias: 'appHoverCard' });
  /** Hover time in ms before the card opens, so passing over the word doesn't flash it. */
  readonly openDelay = input(350);
  /** Grace time in ms after leaving, long enough to move the pointer onto the card. */
  readonly closeDelay = input(200);

  protected readonly isOpen = signal(false);
  protected readonly id = `hc-${nextId++}`;
  protected lastPointer = 'mouse';

  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly vcr = inject(ViewContainerRef);

  private view: EmbeddedViewRef<unknown> | null = null;
  private layer: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pointerY: number | null = null;
  private teardown: (() => void)[] = [];

  constructor() {
    // Plain text triggers (a <span>) still need to be reachable with Tab.
    if (!this.host.matches('a[href], button, input, select, textarea, [tabindex]')) {
      this.host.tabIndex = 0;
    }
    inject(DestroyRef).onDestroy(() => this.close(true));
  }

  protected onPointerEnter(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.pointerY = event.clientY;
    this.schedule(() => this.open(), this.isOpen() ? 0 : this.openDelay());
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.scheduleClose();
  }

  protected onClick(event: MouseEvent): void {
    if (this.lastPointer === 'mouse' || this.isOpen()) return;
    // Touch has no hover: the first tap previews, a second tap follows a link as usual.
    event.preventDefault();
    this.pointerY = event.clientY;
    this.open();
  }

  protected onFocus(): void {
    if (this.host.matches(':focus-visible')) this.schedule(() => this.open(), this.openDelay());
  }

  protected onBlur(event: FocusEvent): void {
    if (!this.layer?.contains(event.relatedTarget as Node | null)) this.scheduleClose();
  }

  private schedule(fn: () => void, delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, delay);
  }

  private scheduleClose(): void {
    this.schedule(() => this.close(), this.closeDelay());
  }

  private cancel = (): void => clearTimeout(this.timer);

  private open(): void {
    if (this.view) return;
    if (active && active !== this) active.close(true);
    active = this;

    const layer = this.doc.createElement('div');
    layer.className = 'hc-layer';
    layer.id = this.id;

    const view = this.vcr.createEmbeddedView(this.card());
    view.detectChanges();
    layer.append(...view.rootNodes);
    this.doc.body.append(layer);

    this.view = view;
    this.layer = layer;
    this.isOpen.set(true);
    this.position();
    layer.dataset['state'] = 'open';
    this.listen();
  }

  private close(immediate = false): void {
    clearTimeout(this.timer);
    const { view, layer } = this;
    if (!view || !layer) return;

    this.teardown.forEach((fn) => fn());
    this.teardown = [];
    this.view = this.layer = null;
    this.pointerY = null;
    this.isOpen.set(false);
    if (active === this) active = null;

    const finish = () => {
      view.destroy();
      layer.remove();
    };
    const reduced = this.doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (immediate || reduced) return finish();
    layer.dataset['state'] = 'closed';
    setTimeout(finish, EXIT_MS);
  }

  private listen(): void {
    const layer = this.layer!;
    const win = this.doc.defaultView!;
    const on = <K extends keyof (HTMLElementEventMap & WindowEventMap)>(
      target: EventTarget,
      type: K,
      fn: (event: any) => void,
      options?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, fn, options);
      this.teardown.push(() => target.removeEventListener(type, fn, options));
    };

    // Moving from the trigger onto the card keeps it open, leaving the card closes it.
    on(layer, 'pointerenter', this.cancel);
    on(layer, 'pointerleave', (e: PointerEvent) => e.pointerType === 'mouse' && this.scheduleClose());
    on(layer, 'focusin', this.cancel);
    on(layer, 'focusout', (e: FocusEvent) => {
      const to = e.relatedTarget as Node | null;
      if (!layer.contains(to) && to !== this.host) this.scheduleClose();
    });

    on(this.doc, 'keydown', (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (layer.contains(this.doc.activeElement)) this.host.focus();
      this.close();
    });
    on(this.doc, 'pointerdown', (e: PointerEvent) => {
      const target = e.target as Node;
      if (!layer.contains(target) && !this.host.contains(target)) this.close();
    });

    const reposition = () => this.position();
    on(win, 'resize', reposition, { passive: true });
    on(win, 'scroll', reposition, { capture: true, passive: true });
  }

  /** Below the trigger, or above it when there's no room; clamped to the viewport sideways. */
  private position(): void {
    const layer = this.layer;
    if (!layer) return;

    // A trigger can wrap across two lines: anchor to the line the pointer is on.
    const rects = Array.from(this.host.getClientRects());
    const y = this.pointerY;
    const anchor =
      (y !== null && rects.find((r) => y >= r.top && y <= r.bottom)) ||
      rects[0] ||
      this.host.getBoundingClientRect();

    const { clientWidth: vw, clientHeight: vh } = this.doc.documentElement;
    const { offsetWidth: w, offsetHeight: h } = layer;

    let top = anchor.bottom + GAP;
    let side = 'bottom';
    if (top + h > vh - MARGIN && anchor.top - GAP - h >= MARGIN) {
      top = anchor.top - GAP - h;
      side = 'top';
    }
    const left = Math.max(MARGIN, Math.min(anchor.left, vw - MARGIN - w));

    layer.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
    layer.dataset['side'] = side;
  }
}
