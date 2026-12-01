import { Component, inject } from '@angular/core';
import { I18n } from '@core/i18n/i18n';
import { RouterLink } from '@angular/router';
import { ProjectCard } from '@components/projects/project-card/project-card';
import { PROJECTS } from '@pages/projects/projects.data';
import { HoverCard } from '@shared/components/hover-card/hover-card';
import { PixelCanvas } from '@shared/components/pixel-canvas/pixel-canvas';
import { PixelDivider } from '@shared/components/pixel-divider/pixel-divider';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { PixelTimeline } from '@shared/components/pixel-timeline/pixel-timeline';
import { PixelLock } from '@shared/components/text-fx/pixel-lock';
import { HoverCardTrigger } from '@shared/directives/hover-card-trigger';
import { TextFx } from '@shared/directives/text-fx';
import { Tr } from '@shared/pipes/tr';
import { DevOptions } from '../../layout/dev-bar/dev-options';
import { IntroBgScene } from './intro-bg-scene';
import { FeedbackPopup } from './feedback-popup/feedback-popup';
import { GithubActivity } from './github-activity/github-activity';
import { LearningList } from './learning-list/learning-list';
import { SKILLS } from './skills.data';
import { VisitorCard } from './visitor-card/visitor-card';

/** School years done so far (2.3 = in the third year), assuming IMS started mid-August 2024. */
function imsYears(start = new Date(2024, 7, 12), now = new Date()): number {
  return Math.min(4, (now.getTime() - start.getTime()) / (365.25 * 24 * 3600 * 1000));
}

@Component({
  selector: 'app-home',
  imports: [
    FeedbackPopup,
    GithubActivity,
    HoverCard,
    HoverCardTrigger,
    LearningList,
    PixelCanvas,
    PixelDivider,
    PixelLogo,
    PixelLock,
    PixelTimeline,
    ProjectCard,
    RouterLink,
    TextFx,
    Tr,
    VisitorCard,
  ],
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly dev = inject(DevOptions);
  protected readonly i18n = inject(I18n);
  protected readonly copy = {
    year: { en: 'year', de: 'Jahr' },
    schoolYear: { en: 'School year 3 of 4', de: 'Schuljahr 3 von 4' },
    ims: {
      en: 'Three years of school with a focus on software development, then a year-long internship. It ends with the Informatiker EFZ and the vocational Matura.',
      de: 'Drei Jahre Schule mit Schwerpunkt Softwareentwicklung, danach ein einjähriges Praktikum. Abschluss mit dem Informatiker EFZ und der Berufsmaturität.',
    },
    projects: { en: 'Projects', de: 'Projekte' },
    allProjects: { en: 'all projects', de: 'alle Projekte' },
    skills: { en: 'What I work with', de: 'Womit ich arbeite' },
    learning: { en: 'Learning independently', de: 'Selbstständig gelernt' },
  };
  protected readonly introBg = new IntroBgScene();

  /** Cursor wipe on the intro background: hand the pointer to the scene in cells. */
  protected wipeIntroBg(event: PointerEvent): void {
    const canvas = (event.currentTarget as HTMLElement).querySelector('.intro-bg canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cell = rect.width / this.introBg.grid.cols;
    this.introBg.setPointer({
      x: (event.clientX - rect.left) / cell,
      y: (event.clientY - rect.top) / cell,
    });
  }
  protected readonly skills = SKILLS;
  protected readonly imsYears = imsYears();
  /** One spotlighted project on home; the full list lives on /projects. */
  protected readonly featuredProject =
    PROJECTS.find((p) => p.slug === 'codex-claude-transfer') ?? PROJECTS[0];
  protected readonly previewProjects = PROJECTS.slice(0, 3);
}
