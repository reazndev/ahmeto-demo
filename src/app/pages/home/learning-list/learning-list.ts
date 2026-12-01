import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HoverCard } from '@shared/components/hover-card/hover-card';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { MonthYear } from '@shared/pipes/month-year';
import { Tr } from '@shared/pipes/tr';
import { LEARNING, LearningItem } from '../learning.data';

const OPEN_DELAY = 140;
const CLOSE_DELAY = 180;
const EXIT_MS = 120;
const CARD_WIDTH = 288; // 72 cells
const RAIL_GAP = 16;
const MARGIN = 12;

/**
 * Calm hairline list of courses, paths and certificates with a single shared floating preview
 * card on the left side that glides between rows and morphs its content without re-animating.
 */
@Component({
  selector: 'app-learning-list',
  imports: [HoverCard, MonthYear, PixelLogo, Tr],
  styleUrl: './learning-list.scss',
  templateUrl: './learning-list.html',
})
export class LearningList {
  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  private readonly previewEl = viewChild<ElementRef<HTMLElement>>('preview');
  private readonly contentEl = viewChild<ElementRef<HTMLElement>>('content');

  protected readonly total = LEARNING.length;
  protected readonly copy = {
    github: { en: 'view on github', de: 'auf GitHub ansehen' },
    fewer: { en: 'show fewer', de: 'weniger anzeigen' },
    all: { en: `show all ${LEARNING.length}`, de: `alle ${LEARNING.length} anzeigen` },
  };
  protected readonly showAll = signal(false);
  protected readonly visible = computed(() => (this.showAll() ? LEARNING : LEARNING.slice(0, 6)));

  protected readonly activeItem = signal<LearningItem | null>(null);
  protected readonly state = signal<'closed' | 'open' | 'closing'>('closed');
  protected readonly pos = signal({ x: 0, y: 0 });
  /** True only after switching between rows while already open, so the first open never glides from (0,0). */
  protected readonly moving = signal(false);
  protected readonly contentHeight = signal<number | null>(null);
  /** Bumped on item switch to trigger a subtle content morph fade. */
  protected readonly swapTick = signal(0);

  private activeRow: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closeAnimTimer: ReturnType<typeof setTimeout> | undefined;
  private preloaded = false;
  private resizeObserver: ResizeObserver | null = null;
  private listening = false;

  constructor() {
    afterRenderEffect(() => {
      const el = this.contentEl()?.nativeElement;
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      if (!el) return;

      const update = () => {
        const h = Math.ceil(el.getBoundingClientRect().height);
        if (h > 0 && h !== this.contentHeight()) {
          this.contentHeight.set(h);
          this.reposition(this.moving());
        }
      };
      update();
      this.resizeObserver = new ResizeObserver(update);
      this.resizeObserver.observe(el);
    });

    this.destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.closeAnimTimer);
      this.resizeObserver?.disconnect();
      this.setGlobalListeners(false);
    });
  }

  protected onRowEnter(item: LearningItem, event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.preloadImages();
    const row = event.currentTarget as HTMLElement;
    clearTimeout(this.timer);
    clearTimeout(this.closeAnimTimer);

    if (this.state() === 'open') {
      if (this.activeItem()?.id === item.id) return;
      this.activeRow = row;
      this.moving.set(true);
      this.activeItem.set(item);
      this.swapTick.update((n) => n + 1);
      this.reposition(true);
      return;
    }

    if (this.state() === 'closing') {
      // Re-entered before fade-out finished: seamlessly keep the same container alive.
      this.activeRow = row;
      this.moving.set(true);
      this.state.set('open');
      if (this.activeItem()?.id !== item.id) {
        this.activeItem.set(item);
        this.swapTick.update((n) => n + 1);
      }
      this.reposition(true);
      return;
    }

    this.timer = setTimeout(() => this.openFirst(item, row), OPEN_DELAY);
  }

  protected onRowLeave(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.scheduleClose();
  }

  protected onRowFocus(item: LearningItem, event: FocusEvent): void {
    const row = event.currentTarget as HTMLElement;
    if (!row.matches(':focus-visible')) return;
    this.preloadImages();
    clearTimeout(this.timer);
    clearTimeout(this.closeAnimTimer);

    if (this.state() === 'open') {
      this.activeRow = row;
      this.moving.set(true);
      this.activeItem.set(item);
      this.swapTick.update((n) => n + 1);
      this.reposition(true);
    } else {
      this.openFirst(item, row);
    }
  }

  protected onRowBlur(event: FocusEvent): void {
    const to = event.relatedTarget as Node | null;
    if (to && (this.host.contains(to) || this.previewEl()?.nativeElement.contains(to))) return;
    this.scheduleClose();
  }

  protected onRowClick(item: LearningItem, event: MouseEvent): void {
    // Touch tap toggles the preview; mouse users already have hover.
    if (matchMedia('(hover: hover)').matches) return;
    const row = event.currentTarget as HTMLElement;
    if (this.state() === 'open' && this.activeItem()?.id === item.id) {
      this.closeNow();
      return;
    }
    this.preloadImages();
    clearTimeout(this.timer);
    clearTimeout(this.closeAnimTimer);
    if (this.state() === 'open') {
      this.activeRow = row;
      this.moving.set(true);
      this.activeItem.set(item);
      this.swapTick.update((n) => n + 1);
      this.reposition(true);
    } else {
      this.openFirst(item, row);
    }
  }

  protected onPreviewEnter(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(this.timer);
    clearTimeout(this.closeAnimTimer);
    if (this.state() === 'closing') this.state.set('open');
  }

  protected onPreviewLeave(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.scheduleClose();
  }

  private openFirst(item: LearningItem, row: HTMLElement): void {
    this.activeRow = row;
    this.moving.set(false);
    this.contentHeight.set(null);
    this.activeItem.set(item);
    this.reposition(false);
    this.state.set('open');
    this.setGlobalListeners(true);
    // Re-clamp once the card has painted its real height.
    requestAnimationFrame(() => this.reposition(false));
  }

  private scheduleClose(): void {
    clearTimeout(this.timer);
    if (this.state() !== 'open') return;
    this.timer = setTimeout(() => this.closeNow(), CLOSE_DELAY);
  }

  private closeNow(): void {
    clearTimeout(this.timer);
    if (this.state() === 'closed') return;
    const reduced = this.doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.finishClose();
      return;
    }
    this.state.set('closing');
    clearTimeout(this.closeAnimTimer);
    this.closeAnimTimer = setTimeout(() => this.finishClose(), EXIT_MS);
  }

  private finishClose(): void {
    this.state.set('closed');
    this.activeItem.set(null);
    this.activeRow = null;
    this.moving.set(false);
    this.contentHeight.set(null);
    this.setGlobalListeners(false);
  }

  private reposition(animate: boolean): void {
    if (!this.activeRow) return;
    const rowRect = this.activeRow.getBoundingClientRect();
    const pageEl = this.doc.querySelector('.page');
    const pageRect = pageEl?.getBoundingClientRect() ?? rowRect;
    const vw = this.doc.documentElement.clientWidth;
    const vh = this.doc.documentElement.clientHeight;
    const cardW = Math.min(CARD_WIDTH, vw - MARGIN * 2);
    const estH =
      this.previewEl()?.nativeElement.offsetHeight || (this.activeItem()?.image ? 270 : 110);

    let x: number;
    let y: number;

    if (vw >= 760) {
      // Sit to the left of the page column, allowed to extend over the left rail/edge so
      // none of the other entries in the list are hidden.
      x = Math.max(MARGIN, Math.round(pageRect.left - cardW - RAIL_GAP));
      const idealY = rowRect.top + rowRect.height / 2 - estH / 2;
      y = Math.round(Math.max(MARGIN, Math.min(idealY, vh - estH - MARGIN)));
    } else {
      // Narrow/mobile fallback: below the row (or above if near the bottom).
      x = Math.round(Math.max(MARGIN, Math.min(rowRect.left, vw - cardW - MARGIN)));
      y = Math.round(rowRect.bottom + 8);
      if (y + estH > vh - MARGIN && rowRect.top - 8 - estH >= MARGIN) {
        y = Math.round(rowRect.top - 8 - estH);
      }
    }

    if (!animate) this.moving.set(false);
    this.pos.set({ x, y });
  }

  private preloadImages(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    for (const item of LEARNING) {
      if (!item.image) continue;
      const img = new Image();
      img.src = item.image;
    }
  }

  private readonly onScrollOrResize = (): void => this.reposition(false);

  private readonly onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.closeNow();
  };

  private readonly onDocPointerDown = (e: PointerEvent): void => {
    const target = e.target as Node | null;
    if (!target) return;
    if (this.host.contains(target) || this.previewEl()?.nativeElement.contains(target)) return;
    this.closeNow();
  };

  private setGlobalListeners(on: boolean): void {
    if (on === this.listening) return;
    this.listening = on;
    const win = this.doc.defaultView;
    if (!win) return;
    if (on) {
      win.addEventListener('scroll', this.onScrollOrResize, { capture: true, passive: true });
      win.addEventListener('resize', this.onScrollOrResize, { passive: true });
      this.doc.addEventListener('keydown', this.onKeydown);
      this.doc.addEventListener('pointerdown', this.onDocPointerDown);
    } else {
      win.removeEventListener('scroll', this.onScrollOrResize, { capture: true });
      win.removeEventListener('resize', this.onScrollOrResize);
      this.doc.removeEventListener('keydown', this.onKeydown);
      this.doc.removeEventListener('pointerdown', this.onDocPointerDown);
    }
  }
}
