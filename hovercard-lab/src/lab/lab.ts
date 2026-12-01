import { NgTemplateOutlet } from '@angular/common';
import { Component } from '@angular/core';
import { HoverCard } from '@shared/components/hover-card/hover-card';
import { PixelMeter } from '@shared/components/pixel-meter/pixel-meter';
import { HoverCardTrigger } from '@shared/directives/hover-card-trigger';
import { TextFx } from '@shared/directives/text-fx';
import { PixelLock } from '@shared/components/text-fx/pixel-lock';
import { BannerArt, BannerKind } from './banner-art';
import { PixelGlyph } from './pixel-glyph';

/** Fraction of school years done, assuming IMS started mid-August 2024. */
function schoolYears(start = new Date(2024, 7, 12), now = new Date()): number {
  return (now.getTime() - start.getTime()) / (365.25 * 24 * 3600 * 1000);
}

@Component({
  selector: 'app-lab',
  imports: [NgTemplateOutlet, HoverCard, HoverCardTrigger, PixelMeter, PixelGlyph, TextFx, PixelLock, BannerArt],
  templateUrl: './lab.html',
  styleUrl: './lab.scss',
})
export class Lab {
  protected readonly banners: { kind: BannerKind | null; name: string }[] = [
    { kind: null, name: 'now · plain dither' },
    { kind: 'code', name: 'a · code minimap' },
    { kind: 'timeline', name: 'b · the 4 years' },
    { kind: 'binary', name: 'c · binary' },
  ];

  protected readonly years = Math.min(4, schoolYears());

  // A school building: roof, columns, step.
  protected readonly school = [
    '.......##.......',
    '.....######.....',
    '...##########...',
    '.##############.',
    '................',
    '..##..##..##..##',
    '..##..##..##..##',
    '..##..##..##..##',
    '..##..##..##..##',
    '................',
    '################',
  ];

  // Aargau's flag: black with two white waves, blue with three white stars.
  protected readonly aargau = [
    'kkkkkkkkkbbbbbbbbb',
    'kkkkkkkkkbbbbbbbbb',
    'kkkkkkkkkbbwbbbwbb',
    'kwwkkkwwkbwwwbwwwb',
    'wkkwwwkkwbbwbbbwbb',
    'kkkkkkkkkbbbbbbbbb',
    'kkkkkkkkkbbbbbbbbb',
    'kkkkkkkkkbbbbbbbbb',
    'kwwkkkwwkbbbbwbbbb',
    'wkkwwwkkwbbbwwwbbb',
    'kkkkkkkkkbbbbwbbbb',
    'kkkkkkkkkbbbbbbbbb',
    'kkkkkkkkkbbbbbbbbb',
  ];
  protected readonly aargauColors = { k: 'black', w: 'var(--ink)', b: 'var(--acc-alt)' };
}
