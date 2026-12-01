import {
  Component,
  DestroyRef,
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
} from './card-renderer';
import { rollTraits } from './pebble-traits';

interface StoredCard {
  visitorNumber: number;
  seed: number;
  visitedAt: string;
}

const STORAGE_KEY = 'ahmeto-visitor-card-v1';
const COUNTER_KEY = 'ahmeto-visitor-counter-v1';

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

function randomSeed(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  }
  return Math.floor(Math.random() * 0xffffffff) || 1;
}

/**
 * Arc / Zen Browser inspired collectible visitor pass with an NFT-style layered pixel Pebble,
 * smooth 3D hover tilt, reroll shuffle, clipboard PNG copy, and PNG download.
 */
@Component({
  selector: 'app-visitor-card',
  imports: [Tr],
  styleUrl: './visitor-card.scss',
  templateUrl: './visitor-card.html',
})
export class VisitorCard {
  protected readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('cardCanvas');

  protected readonly copy = {
    heading: { en: 'Visitor pass', de: 'Besucherkarte' },
    lead: {
      en: 'Mint a one-of-a-kind pixel Pebble card from your visit.',
      de: 'Erstelle dir eine einzigartige Pixel-Pebble-Karte für deinen Besuch.',
    },
    generate: { en: 'generate visitor card', de: 'Besucherkarte erstellen' },
    copyImg: { en: 'copy image', de: 'Bild kopieren' },
    copied: { en: 'copied', de: 'kopiert' },
    copiedText: { en: 'copied text', de: 'Text kopiert' },
    savePng: { en: 'save png', de: 'PNG speichern' },
    reroll: { en: 'reroll pebble', de: 'neu würfeln' },
  };

  private readonly stored = signal<StoredCard | null>(readStoredCard());
  protected readonly rolling = signal(false);
  protected readonly copyStatus = signal<'idle' | 'copied' | 'copied-text'>('idle');
  protected readonly tilt = signal({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  protected readonly card = computed<VisitorCardData | null>(() => {
    const s = this.stored();
    if (!s) return null;
    return {
      visitorNumber: s.visitorNumber,
      seed: s.seed,
      visitedAt: s.visitedAt,
      traits: rollTraits(s.seed),
    };
  });

  protected readonly ariaSummary = computed(() => {
    const c = this.card();
    if (!c) return '';
    return `${formatPassId(c.visitorNumber)} (${formatOrdinal(c.visitorNumber, this.i18n.lang())}) — ${c.traits.stone.label} Pebble`;
  });

  private rollTimer: ReturnType<typeof setInterval> | undefined;
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const data = this.card();
      const lang = this.i18n.lang();
      const canvasEl = this.canvasRef()?.nativeElement;
      if (!data || !canvasEl) return;

      const draw = () => {
        const rendered = renderVisitorCardCanvas(data, lang);
        canvasEl.width = rendered.width;
        canvasEl.height = rendered.height;
        const ctx = canvasEl.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        ctx.drawImage(rendered, 0, 0);
      };

      draw();
      // Redraw once Paper Mono finishes loading if it wasn't ready yet.
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(draw);
      }
    });

    this.destroyRef.onDestroy(() => {
      clearInterval(this.rollTimer);
      clearTimeout(this.statusTimer);
    });
  }

  protected generate(): void {
    const visitorNumber = claimVisitorNumber();
    const visitedAt = new Date().toISOString();
    this.animateRoll(visitorNumber, visitedAt);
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

  protected onCardMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    this.tilt.set({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 11,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  }

  protected onCardLeave(): void {
    this.tilt.set({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }

  protected async copyImage(): Promise<void> {
    const data = this.card();
    if (!data) return;
    const canvas = renderVisitorCardCanvas(data, this.i18n.lang());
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
      const text = `ahmeto.ch — ${formatPassId(data.visitorNumber)} (${formatOrdinal(data.visitorNumber, this.i18n.lang())}) · ${data.traits.stone.label} Pebble`;
      await navigator.clipboard.writeText(text);
      this.flashCopy('copied-text');
    } catch {
      // Clipboard completely unavailable.
    }
  }

  protected async savePng(): Promise<void> {
    const data = this.card();
    if (!data) return;
    const canvas = renderVisitorCardCanvas(data, this.i18n.lang());
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ahmeto-visitor-${String(data.visitorNumber).padStart(4, '0')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private flashCopy(status: 'copied' | 'copied-text'): void {
    clearTimeout(this.statusTimer);
    this.copyStatus.set(status);
    this.statusTimer = setTimeout(() => this.copyStatus.set('idle'), 2000);
  }
}
