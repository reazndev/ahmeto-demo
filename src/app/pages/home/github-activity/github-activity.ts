import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '@core/i18n/i18n';
import { PixelCanvas } from '@shared/components/pixel-canvas/pixel-canvas';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { Tr } from '@shared/pipes/tr';
import { ContributionDay, ContributionsScene, MARGIN, PITCH, ROWS } from './contributions-scene';

const USER = 'ahmojo';

type Copy = { en: string; de: string };

/**
 * The heading follows the visitor's clock: [from hour, phrases]. The slot that started last wins,
 * and one of its phrases is picked at random on each visit.
 */
const TITLES: [number, Copy[]][] = [
  [
    0,
    [
      { en: 'What I do instead of sleeping', de: 'Was ich mache, statt zu schlafen' },
      { en: 'Why I look tired at school', de: 'Warum ich in der Schule müde aussehe' },
      { en: 'Just one more commit, then bed', de: 'Nur noch ein Commit, dann ins Bett' },
      { en: 'Somehow it is 3 a.m. again', de: 'Irgendwie ist es schon wieder 3 Uhr' },
    ],
  ],
  [
    5,
    [
      { en: 'What I do instead of breakfast', de: 'Was ich mache, statt zu frühstücken' },
      { en: 'What I do before the first coffee', de: 'Was ich vor dem ersten Kaffee mache' },
      { en: 'Pushing code before the bus comes', de: 'Code pushen, bevor der Bus kommt' },
      { en: 'Up early, or never went to bed', de: 'Früh auf, oder gar nie im Bett gewesen' },
    ],
  ],
  [
    9,
    [
      { en: 'What I do between classes', de: 'Was ich zwischen den Lektionen mache' },
      { en: 'What I think about during maths', de: 'Woran ich im Matheunterricht denke' },
      { en: 'Side projects, during the break', de: 'Nebenprojekte, in der Pause' },
      { en: 'Technically this counts as school', de: 'Technisch gesehen zählt das als Schule' },
    ],
  ],
  [
    12,
    [
      { en: 'What I do instead of lunch', de: 'Was ich mache, statt Mittag zu essen' },
      { en: 'Lunch break, well spent', de: 'Mittagspause, gut genutzt' },
      {
        en: 'Eating with one hand, typing with the other',
        de: 'Mit einer Hand essen, mit der anderen tippen',
      },
    ],
  ],
  [
    14,
    [
      { en: 'What I do after school', de: 'Was ich nach der Schule mache' },
      { en: 'Homework can wait', de: 'Die Hausaufgaben können warten' },
      { en: 'School is out, the editor is open', de: 'Schule aus, Editor auf' },
      { en: 'The second shift starts now', de: 'Jetzt beginnt die zweite Schicht' },
    ],
  ],
  [
    18,
    [
      { en: 'What I do instead of going out', de: 'Was ich mache, statt rauszugehen' },
      { en: 'Where my evenings go', de: 'Wo meine Abende hingehen' },
      { en: 'Dinner first, then a few commits', de: 'Zuerst Znacht, dann ein paar Commits' },
      { en: 'My plans for tonight, mostly', de: 'Meine Pläne für heute Abend, grösstenteils' },
    ],
  ],
  [
    22,
    [
      { en: 'What I do instead of sleeping', de: 'Was ich mache, statt zu schlafen' },
      { en: 'Just one more commit, then bed', de: 'Nur noch ein Commit, dann ins Bett' },
      { en: 'Tomorrow-me will deal with it', de: 'Das Morgen-Ich kümmert sich darum' },
      { en: 'Late night, green squares', de: 'Spät in der Nacht, grüne Quadrate' },
    ],
  ],
];

function titleFor(hour: number): Copy {
  const phrases = [...TITLES].reverse().find(([from]) => hour >= from)![1];
  return phrases[Math.floor(Math.random() * phrases.length)];
}
/** This year and last: more weeks than fit, so the grid always fills the column. */
const YEAR = new Date().getFullYear();
const API = `https://github-contributions-api.jogruber.de/v4/${USER}?y=${YEAR - 1}&y=${YEAR}`;

interface Hovered {
  data: ContributionDay;
  /** Centre top of the day block, in px relative to the calendar. */
  x: number;
  y: number;
  align: 'start' | 'center' | 'end';
}

/**
 * GitHub contribution calendar, drawn on the pixel grid. Shows as many recent weeks as fit the
 * column; clicking a day opens that day's activity on GitHub.
 */
@Component({
  selector: 'app-github-activity',
  imports: [PixelCanvas, PixelLogo, Tr],
  styleUrl: './github-activity.scss',
  templateUrl: './github-activity.html',
})
export class GithubActivity {
  protected readonly i18n = inject(I18n);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required(PixelCanvas);

  protected readonly scene = new ContributionsScene();
  protected readonly rows = ROWS;
  protected readonly profile = `https://github.com/${USER}`;
  protected readonly user = USER;

  protected readonly total = signal<number | null>(null);
  protected readonly failed = signal(false);
  protected readonly hovered = signal<Hovered | null>(null);
  /** Month labels: text and left offset in px, one per month that starts in a visible week. */
  protected readonly months = signal<{ label: string; left: number }[]>([]);

  protected readonly copy = {
    title: titleFor(new Date().getHours()),
    total: { en: 'contributions in the last year', de: 'Beiträge im letzten Jahr' },
    failed: {
      en: 'Could not load the activity.',
      de: 'Aktivität konnte nicht geladen werden.',
    },
    profile: { en: 'GitHub profile', de: 'GitHub-Profil' },
  };

  protected readonly tipCount = computed(() => {
    const day = this.hovered()?.data;
    if (!day) return '';
    const de = this.i18n.lang() === 'de';
    if (day.count === 0) return de ? 'Keine Beiträge' : 'No contributions';
    if (day.count === 1) return de ? '1 Beitrag' : '1 contribution';
    return `${day.count} ${de ? 'Beiträge' : 'contributions'}`;
  });

  protected readonly tipDate = computed(() => {
    const day = this.hovered()?.data;
    if (!day) return '';
    return new Date(`${day.date}T00:00:00`)
      .toLocaleDateString(this.locale(), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
      .replace('Sept', 'Sep');
  });

  constructor() {
    // Month names follow the language.
    effect(() => {
      this.i18n.lang();
      this.updateMonths();
    });

    afterNextRender(() => {
      fetch(API)
        .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
        .then((json: { contributions: ContributionDay[] }) => {
          const today = isoDate(new Date());
          const yearAgo = new Date();
          yearAgo.setFullYear(yearAgo.getFullYear() - 1);
          const from = isoDate(yearAgo);
          // The API fills the current year up to Dec 31; drop the future.
          const days = json.contributions.filter((d) => d.date <= today);
          this.scene.setDays(days);
          this.total.set(days.filter((d) => d.date > from).reduce((sum, d) => sum + d.count, 0));
          this.canvas().refresh();
          this.updateMonths();
        })
        .catch(() => this.failed.set(true));

      // The visible weeks change with the width; months follow.
      const resize = new ResizeObserver(() => this.updateMonths());
      resize.observe(this.host);
    });
  }

  protected onPointer(event: PointerEvent): void {
    const canvas = this.canvasEl();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cell = rect.width / this.scene.grid.cols;
    const hit = this.scene.dayAt(
      (event.clientX - rect.left) / cell,
      (event.clientY - rect.top) / cell,
    );
    if (!hit) return this.hovered.set(null);

    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = rect.left - box.left + (MARGIN + hit.week * PITCH + 1) * cell;
    this.hovered.set({
      data: hit.data,
      x,
      y: rect.top - box.top + (MARGIN + hit.day * PITCH) * cell,
      // Near an edge, anchor the tip on that side so it never leaves the column.
      align: x < box.width * 0.2 ? 'start' : x > box.width * 0.8 ? 'end' : 'center',
    });
  }

  /** Open the clicked day's activity on GitHub. */
  protected onClick(): void {
    const day = this.hovered()?.data;
    if (!day) return;
    window.open(
      `${this.profile}?tab=overview&from=${day.date}&to=${day.date}`,
      '_blank',
      'noopener',
    );
  }

  protected onLeave(): void {
    this.hovered.set(null);
  }

  private updateMonths(): void {
    const canvas = this.canvasEl();
    if (!canvas) return;
    const cell = canvas.getBoundingClientRect().width / this.scene.grid.cols || 4;
    const offset = canvas.offsetLeft;
    const fmt = new Intl.DateTimeFormat(this.locale(), { month: 'short' });
    const months: { label: string; left: number }[] = [];
    let last = -1;
    this.scene.visibleWeeks.forEach((week, w) => {
      const first = week.find((d) => d);
      if (!first) return;
      const date = new Date(`${first.date}T00:00:00`);
      if (date.getMonth() === last) return;
      last = date.getMonth();
      // Skip a partial first column so its label doesn't collide with the next month.
      if (w === 0 && date.getDate() > 7) return;
      // en-GB says "Sept"; keep every label three letters.
      months.push({
        label: fmt.format(date).slice(0, 3),
        left: offset + (MARGIN + w * PITCH) * cell,
      });
    });
    this.months.set(months);
  }

  private canvasEl(): HTMLCanvasElement | null {
    return this.host.querySelector('.grid canvas');
  }

  private locale(): string {
    return this.i18n.lang() === 'de' ? 'de-CH' : 'en-GB';
  }
}

function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
