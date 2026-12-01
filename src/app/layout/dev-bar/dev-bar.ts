import { Component, inject, signal } from '@angular/core';
import {
  CardBorderStyle,
  DevOptions,
  HomeProjectsStyle,
  IconStyle,
  IntroBgStyle,
  TagStyle,
} from './dev-options';

/** Floating left-side preview panel so the client can compare visual options live. */
@Component({
  selector: 'app-dev-bar',
  styleUrl: './dev-bar.scss',
  templateUrl: './dev-bar.html',
})
export class DevBar {
  protected readonly opts = inject(DevOptions);
  /** Starts collapsed so the page loads clean; click the toggle button to expand. */
  protected readonly open = signal(false);

  protected readonly iconChoices: { value: IconStyle; label: string }[] = [
    { value: 'regular', label: 'regular' },
    { value: 'muted', label: 'muted' },
    { value: 'tint', label: 'green' },
  ];

  protected readonly borderChoices: { value: CardBorderStyle; label: string }[] = [
    { value: 'none', label: 'none' },
    { value: 'dotted', label: 'dotted' },
  ];

  protected readonly tagChoices: { value: TagStyle; label: string }[] = [
    { value: 'boxed', label: 'boxed' },
    { value: 'plain', label: 'plain' },
  ];

  protected readonly introBgChoices: { value: IntroBgStyle; label: string }[] = [
    { value: 'on', label: 'on' },
    { value: 'off', label: 'off' },
  ];

  protected readonly projectChoices: { value: HomeProjectsStyle; label: string }[] = [
    { value: 'featured', label: '1 big' },
    { value: 'row', label: '3 row' },
  ];
}
