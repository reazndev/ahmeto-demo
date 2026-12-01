import { Component, inject, input } from '@angular/core';
import { I18n } from '@core/i18n/i18n';
import { ProjectStats as Stats } from '../project';

/** Quiet repo stats for a project card: stars, forks and release downloads. */
@Component({
  selector: 'app-project-stats',
  styleUrl: './project-stats.scss',
  template: `
    @let s = stats();
    <span class="stat" [attr.title]="s.stars + ' stars'">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5l2.9 5.9 6.6 1-4.8 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.8-4.6 6.6-1z" />
      </svg>
      {{ fmt(s.stars) }}
    </span>
    <span class="stat" [attr.title]="s.forks + ' forks'">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="6" cy="5" r="2.5" />
        <circle cx="18" cy="5" r="2.5" />
        <circle cx="12" cy="19" r="2.5" />
        <path d="M6 7.5V9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7.5M12 12v4.5" />
      </svg>
      {{ fmt(s.forks) }}
    </span>
    <span class="stat" [attr.title]="s.downloads + ' release downloads'">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3v12M7 10l5 5 5-5M4 17v3h16v-3" />
      </svg>
      {{ fmt(s.downloads) }}
    </span>
  `,
})
export class ProjectStats {
  readonly stats = input.required<Stats>();
  private readonly i18n = inject(I18n);

  protected fmt(n: number): string {
    return n.toLocaleString(this.i18n.lang() === 'de' ? 'de-CH' : 'en-US');
  }
}
