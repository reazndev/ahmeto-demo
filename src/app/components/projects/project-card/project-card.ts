import { Component, computed, input } from '@angular/core';
import { PixelCanvas } from '@shared/components/pixel-canvas/pixel-canvas';
import { SnapToGrid } from '@shared/directives/snap-to-grid';
import { Tr } from '@shared/pipes/tr';
import { Project } from '../project';
import { ProjectStats } from '../project-stats/project-stats';
import { TagList } from '../tag-list/tag-list';

/** A project: pixel cover, then title, one line and tags. `featured` makes it the big one. */
@Component({
  selector: 'app-project-card',
  imports: [PixelCanvas, TagList, SnapToGrid, Tr, ProjectStats],
  styleUrl: './project-card.scss',
  templateUrl: './project-card.html',
  host: {
    '[class.featured]': 'featured()',
    '(mouseenter)': 'scene().setActive(true)',
    '(mouseleave)': 'scene().setActive(false)',
    '(focusin)': 'scene().setActive(true)',
    '(focusout)': 'scene().setActive(false)',
  },
})
export class ProjectCard {
  readonly project = input.required<Project>();
  readonly featured = input(false);
  /** Optional height in pixel-grid rows for the cover art (defaults to 60 featured, 32 normal). */
  readonly rows = input<number>();
  protected readonly scene = computed(() => this.project().art());
}
