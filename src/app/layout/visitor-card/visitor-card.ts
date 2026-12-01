import {
  Component,
  DestroyRef,
  booleanAttribute,
  input,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '@core/i18n/i18n';
import { Tr } from '@shared/pipes/tr';
import {
  VisitorCardData,
  canvasToBlob,
  formatOrdinal,
  formatPassId,
  renderVisitorCardCanvas,
  traitSummary,
} from './card-renderer';
import { posterFor, renderPebbleArt } from './pebble-art';
import { PebbleTraits, rollTraits } from './pebble-traits';

interface StoredCard {
  visitorNumber: number;
  seed: number;
  visitedAt: string;
}

const STORAGE_KEY = 'ahmeto-visitor-card-v1';
const COUNTER_KEY = 'ahmeto-visitor-counter-v1';
const BROWSER_SEED_KEY = 'ahmeto-visitor-browser-seed-v1';

function readStoredCard(): StoredCard | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCard>;
    if (
      typeof parsed.visitorNumber === 'number' &&
      typeof parsed.seed === 'number' &&
      typeof parsed.visitedAt === 'string'
    ) {
      return parsed as StoredCard;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Local visitor counter fallback until wired to the backend counter endpoint.
 * Persists per browser so each visitor keeps their own visitor number.
 */
function claimVisitorNumber(): number {
  try {
    const raw = localStorage.getItem(COUNTER_KEY);
    const base = raw ? Number(raw) : 141 + Math.floor(Math.random() * 180);
    const next = Number.isFinite(base) ? base + 1 : 142;
    localStorage.setItem(COUNTER_KEY, String(next));
    return next;
  } catch {
    return 142;
  }
}

/** An image, or null if it fails to load. */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * A random seed made once per browser and kept in localStorage, so the card's background is the
 * same on every visit. Without storage (private mode) it lasts for this page load.
 */
function browserSeed(): number {
  try {
    const saved = Number(localStorage.getItem(BROWSER_SEED_KEY));
    if (saved > 0 && Number.isInteger(saved)) return saved;
    const seed = randomSeed();
    localStorage.setItem(BROWSER_SEED_KEY, String(seed));
    return seed;
  } catch {
    return (memorySeed ??= randomSeed());
  }
}
let memorySeed: number | undefined;

function randomSeed(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  }
  return Math.floor(Math.random() * 0xffffffff) || 1;
}

/** Seed for the teaser in the peek before a visitor has claimed a card. */
const TEASER_SEED = 0x2602fe22;

/** Size of the peeking preview card, in CSS px (16:9, like the card). */
const PEEK_W = 160;
const PEEK_H = 90;

/**
 * Button that opens a centred pixel-face `<dialog>` modal (matching FeedbackPopup) with an
 * Arc/Zen-style collectible Pebble visitor pass, reroll shuffle, clipboard copy, and PNG export.
 *
 * `floating`: docked bottom-left of the window, outside the column, with a small preview of the
 * card peeking out from behind the button (wide windows only). Without it, it's a plain button
 * (the footer's copy, used on narrow windows).
 */
@Component({
  selector: 'app-visitor-card',
  imports: [Tr],
  styleUrl: './visitor-card.scss',
  templateUrl: './visitor-card.html',
  host: { '[class.floating]': 'floating()' },
})
export class VisitorCard {
  readonly floating = input(false, { transform: booleanAttribute });
  private readonly peekRef = viewChild<ElementRef<HTMLCanvasElement>>('peekCanvas');
  protected readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('cardCanvas');

  protected readonly copy = {
    trigger: { en: 'visitor card', de: 'Besucherkarte' },
    title: { en: 'Your visitor pass', de: 'Deine Besucherkarte' },
    close: { en: 'Close', de: 'Schliessen' },
    copyImg: { en: 'Copy image', de: 'Bild kopieren' },
    copied: { en: 'Copied', de: 'Kopiert' },
    copiedText: { en: 'Copied text', de: 'Text kopiert' },
    savePng: { en: 'Save PNG', de: 'PNG speichern' },
    reroll: { en: 'Reroll', de: 'Neu würfeln' },
  };

  protected readonly openCount = signal(0);
  private readonly stored = signal<StoredCard | null>(readStoredCard());
  /** This browser's seed for the background pattern: the same before and after every reroll. */
  private readonly backdropSeed = browserSeed();
  protected readonly rolling = signal(false);
  protected readonly copyStatus = signal<'idle' | 'copied' | 'copied-text'>('idle');

  protected readonly card = computed<VisitorCardData | null>(() => {
    const s = this.stored();
    if (!s) return null;
    return {
      visitorNumber: s.visitorNumber,
      seed: s.seed,
      visitedAt: s.visitedAt,
      traits: rollTraits(s.seed),
      backdropSeed: this.backdropSeed,
    };
  });

  protected readonly ariaSummary = computed(() => {
    const c = this.card();
    if (!c) return '';
    return `${formatPassId(c.visitorNumber)} (${formatOrdinal(c.visitorNumber, this.i18n.lang())}) — ${traitSummary(c.traits)}`;
  });

  /** The rendered 3D Pebble per seed (pebble-art.ts); a card draws without it until it arrives. */
  private readonly arts = signal<ReadonlyMap<number, CanvasImageSource>>(new Map());
  private readonly pending = new Set<number>();

  private rollTimer: ReturnType<typeof setInterval> | undefined;
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const data = this.card();
      const lang = this.i18n.lang();
      const canvasEl = this.canvasRef()?.nativeElement;
      if (!data || !canvasEl) return;

      const art = this.artFor(data.seed, data.traits);
      const draw = () => {
        const rendered = renderVisitorCardCanvas(data, lang, { art });
        canvasEl.width = rendered.width;
        canvasEl.height = rendered.height;
        const ctx = canvasEl.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        ctx.drawImage(rendered, 0, 0);
      };

      draw();
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(draw);
      }
    });

    // The peek: the visitor's own card, or a masked teaser (#????) before they have one.
    effect(() => {
      const canvasEl = this.peekRef()?.nativeElement;
      if (!canvasEl) return;
      const lang = this.i18n.lang();
      const own = this.card();
      const data: VisitorCardData = own ?? {
        visitorNumber: 0,
        seed: TEASER_SEED,
        visitedAt: new Date().toISOString(),
        traits: rollTraits(TEASER_SEED),
        backdropSeed: this.backdropSeed,
      };

      const art = this.artFor(data.seed, data.traits);
      const draw = () => {
        const rendered = renderVisitorCardCanvas(data, lang, { masked: !own, art });
        const dpr = Math.max(1, Math.round(devicePixelRatio || 1));
        canvasEl.width = PEEK_W * dpr;
        canvasEl.height = PEEK_H * dpr;
        const ctx = canvasEl.getContext('2d')!;
        // A downscale, so smooth it: nearest-neighbour would drop most of the grid dots.
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(rendered, 0, 0, canvasEl.width, canvasEl.height);
      };

      draw();
      void document.fonts?.ready.then(draw);
    });

    this.destroyRef.onDestroy(() => {
      clearInterval(this.rollTimer);
      clearTimeout(this.statusTimer);
    });
  }

  /** The art for `seed` if it has been rendered; otherwise starts rendering it and returns null. */
  private artFor(seed: number, traits: PebbleTraits): CanvasImageSource | null {
    const art = this.arts().get(seed);
    if (art || this.pending.has(seed)) return art ?? null;
    this.pending.add(seed);
    void renderPebbleArt(traits)
      .then(
        (rendered): CanvasImageSource | Promise<CanvasImageSource | null> =>
          rendered ?? loadImage(posterFor(traits)),
      )
      .then((result) => {
        this.pending.delete(seed);
        if (!result) return;
        const next = new Map(this.arts());
        // Rerolls shuffle through many seeds; keep only the latest few.
        if (next.size >= 12) next.delete(next.keys().next().value!);
        next.set(seed, result);
        this.arts.set(next);
      });
    return null;
  }

  protected openModal(): void {
    if (!this.stored()) {
      this.animateRoll(claimVisitorNumber(), new Date().toISOString());
    }
    this.openCount.update((n) => n + 1);
    const dlg = this.dialog().nativeElement;
    if (!dlg.open) dlg.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected onClosed(): void {
    clearTimeout(this.statusTimer);
    this.copyStatus.set('idle');
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  protected reroll(): void {
    const cur = this.stored();
    if (!cur) return;
    this.animateRoll(cur.visitorNumber, cur.visitedAt);
  }

  private animateRoll(visitorNumber: number, visitedAt: string): void {
    clearInterval(this.rollTimer);
    const reduced =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.commitCard({ visitorNumber, seed: randomSeed(), visitedAt });
      return;
    }

    this.rolling.set(true);
    let ticks = 0;
    const totalTicks = 5;
    this.stored.set({ visitorNumber, seed: randomSeed(), visitedAt });

    this.rollTimer = setInterval(() => {
      ticks++;
      const next: StoredCard = { visitorNumber, seed: randomSeed(), visitedAt };
      if (ticks >= totalTicks) {
        clearInterval(this.rollTimer);
        this.rolling.set(false);
        this.commitCard(next);
      } else {
        this.stored.set(next);
      }
    }, 65);
  }

  private commitCard(card: StoredCard): void {
    this.stored.set(card);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(card));
    } catch {
      // Ignore private-browsing storage errors.
    }
  }

  protected async copyImage(): Promise<void> {
    const data = this.card();
    if (!data) return;
    const canvas = renderVisitorCardCanvas(data, this.i18n.lang(), {
      art: this.arts().get(data.seed),
    });
    try {
      const blob = await canvasToBlob(canvas);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        this.flashCopy('copied');
        return;
      }
    } catch {
      // Fall through to text copy fallback below.
    }

    try {
      const text = `ahmet — ${formatPassId(data.visitorNumber)} (${formatOrdinal(data.visitorNumber, this.i18n.lang())}) · ${traitSummary(data.traits)}`;
      await navigator.clipboard.writeText(text);
      this.flashCopy('copied-text');
    } catch {
      // Clipboard unavailable.
    }
  }

  protected async savePng(): Promise<void> {
    const data = this.card();
    if (!data) return;
    const canvas = renderVisitorCardCanvas(data, this.i18n.lang(), {
      art: this.arts().get(data.seed),
    });
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ahmet-visitor-${String(data.visitorNumber).padStart(4, '0')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private flashCopy(status: 'copied' | 'copied-text'): void {
    clearTimeout(this.statusTimer);
    this.copyStatus.set(status);
    this.statusTimer = setTimeout(() => this.copyStatus.set('idle'), 2000);
  }
}
