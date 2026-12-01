/**
 * Real vector logos, pixelated at runtime by <app-pixel-logo>.
 * - github: GitHub's Octicons "mark-github" (MIT).
 * - linkedin: LinkedIn mark (Simple Icons path, CC0) on a white plate so the "in" shows.
 * - mail: a plain envelope; email has no brand logo.
 * - swiss: the Swiss flag drawn on a 10x10 grid so the cross lands on whole pixels;
 *   corner cells are cut for pixel-rounded edges.
 * - school: a pixel school building (roof, four columns, step) on a 16x16 grid.
 * - tryhackme, bootdev, hackathon: 16x16 pixel marks for the learning list.
 * - briefcase, search, chat, more: plain filled glyphs (feedback source picker).
 * - Skill icons: see ./skill-icons.ts.
 */
import { SKILL_ICONS } from './skill-icons';

export const LOGOS = {
  ...SKILL_ICONS,
  tryhackme: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <path fill="#c11111" d="M6 3h4v1h2v1h1v1h1v1H2V6h1V5h1V4h2zM1 7h9v1H1zM1 8h6v1H1z"/>
    <path fill="#88cc14" d="M10 7h5v1h-5zM7 8h8v1H7zM1 9h14v2H1zM2 11h12v1H2zM3 12h10v1H3z"/>
    <path fill="#eff0f2" d="M4 6h1v2H4zM6 6h2v1H6zM7 7h1v1H7zM9 9h1v2H9zM11 9h2v1h-2zM12 10h1v1h-1zM5 10h2v1H5z"/>
  </svg>`,
  bootdev: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <path fill="#e0a93b" d="M4 2h7v2H4zM5 4h6v1H5z"/>
    <path fill="#f5d37a" d="M5 2h5v1H5z"/>
    <path fill="#8c5228" d="M5 5h6v4H5zM5 9h7v1H5zM4 10h9v2H4zM4 12h10v1H4z"/>
    <path fill="#b5703c" d="M6 5h1v5H6zM5 10h6v1H5z"/>
    <path fill="#f5d37a" d="M9 9h2v1H9z"/>
    <path fill="#3d2415" d="M4 13h4v1H4zM10 13h4v1h-4z"/>
  </svg>`,
  hackathon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <path fill="#d8b254" d="M3 2h10v1H3zM1 3h2v3H1zM13 3h2v3h-2zM2 6h2v1H2zM12 6h2v1h-2zM4 3h8v5H4zM5 8h6v1H5zM7 9h2v2H7zM5 11h6v1H5z"/>
    <path fill="#f4dc92" d="M4 2h8v1H4zM5 3h2v4H5z"/>
    <path fill="#101012" d="M2 4h1v2H2zM13 4h1v2h-1z"/>
    <path fill="#8a6c28" d="M4 12h8v2H4z"/>
  </svg>`,
  swiss: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" shape-rendering="crispEdges">
    <path fill="#da291c" d="M1 0h8v1h1v8H9v1H1V9H0V1h1z"/>
    <path fill="#ffffff" d="M4 2h2v2h2v2H6v2H4V6H2V4h2z"/>
  </svg>`,
  school: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <path fill="#eff0f2" d="M7 2h2v1h2v1h2v1h2v1H1V5h2V4h2V3h2zM1 7h2v4H1zM5 7h2v4H5zM9 7h2v4H9zM13 7h2v4h-2zM0 12h16v1H0z"/>
  </svg>`,
  mail: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <rect x="1.5" y="4" width="21" height="16" rx="2" fill="#f1f3f4"/>
    <path d="M2.8 5.6 12 12.6l9.2-7" fill="none" stroke="#ea4335" stroke-width="2.4"
      stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  github: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <path fill="#f0f6fc" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.06-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>
  </svg>`,
  linkedin: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <rect x="2" y="2" width="20" height="20" fill="#ffffff"/>
    <path fill="#0a66c2" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.948 1.637-1.927 3.37-1.927 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
  </svg>`,
  briefcase: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <path fill="#eff0f2" fill-rule="evenodd" d="M4.5 1h7v4h-1.8V2.8H6.3V5H4.5zM.5 5h15v10H.5z"/>
    <rect x="0.5" y="9" width="15" height="1.5" fill="#101012"/>
  </svg>`,
  search: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <circle cx="6.5" cy="6.5" r="4.7" fill="none" stroke="#eff0f2" stroke-width="2.2"/>
    <path d="M10 10l4.5 4.5" stroke="#eff0f2" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`,
  chat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <path fill="#eff0f2" d="M3 1.5h10A2.5 2.5 0 0 1 15.5 4v5A2.5 2.5 0 0 1 13 11.5H8l-4 3.5v-3.5H3A2.5 2.5 0 0 1 .5 9V4A2.5 2.5 0 0 1 3 1.5z"/>
    <g fill="#101012"><circle cx="4.6" cy="6.5" r="1.2"/><circle cx="8" cy="6.5" r="1.2"/><circle cx="11.4" cy="6.5" r="1.2"/></g>
  </svg>`,
  more: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <g fill="#eff0f2"><rect x="0" y="6" width="4" height="4"/><rect x="6" y="6" width="4" height="4"/><rect x="12" y="6" width="4" height="4"/></g>
  </svg>`,
} as const;

export type LogoName = keyof typeof LOGOS;
