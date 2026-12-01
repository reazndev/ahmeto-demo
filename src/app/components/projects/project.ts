import { Localized } from '@core/i18n/i18n';
import { ArtScene } from './project-art/art-scene';

export interface Project {
  slug: string;
  title: string;
  /** One short sentence. */
  summary: Localized;
  tags: string[];
  href: string;
  /** A fresh scene per card: scenes hold state, so they can't be shared. */
  art: () => ArtScene;
  /** Optional repo stats shown under the summary (placeholder values until the API exists). */
  stats?: ProjectStats;
}

export interface ProjectStats {
  stars: number;
  forks: number;
  /** Total release (binary) downloads across all releases. */
  downloads: number;
}
