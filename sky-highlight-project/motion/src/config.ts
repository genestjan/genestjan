// Single source of truth for all text, colours, timing and anchor data.
// Edit here (or pass a partial override via the `config` composition prop).

import override from './timing.override.json';

export type Keyframe = {t: number; x: number; y: number}; // t in seconds, x/y as fraction of frame
export type Point = {x: number; y: number};

const o = override as {impact_s?: number; finale_start_s?: number; end_s?: number};
const fs0 = o.finale_start_s ?? 7.5;

export const config = {
  fps: 60,
  text: {
    badge: 'DISTRICT 10 • GSCAA',
    athlete: 'SKY',
    team: 'SPED RANGERS',
    subtitle: 'SPED RANGERS • DISTRICT 10',
    footer: 'GSCAA',
    number: '5', // jersey number, shown as "#5" in the callout; set '' to hide
    // GSCAA = General Santos City Athletic Association (reference only, not rendered)
    footerLong: 'General Santos City Athletic Association',
  },
  colors: {
    // Kit: black with neon-green leopard print (sampled from the jersey)
    primary: '#121214', // kit black
    accent: '#A6F03C', // neon green
    secondary: '#739C32', // sampled darker green, for gradients
    ink: '#FFFFFF',
    panel: 'rgba(8,12,28,0.86)',
    bars: '#000000',
    qaBackground: '#7d8288', // only used by AllOverlays preview
  },
  // seconds. impact / finaleStart / end can be overridden by src/timing.override.json
  // (written by `npm run sync-timing` from ../work/timing.json: impact_s, finale_start_s, end_s).
  timing: {
    hookStart: 0,
    badgeIn: 0.4,
    badgeOut: 1.9,
    callout: {in: 2.3, out: 5.2},
    impact: o.impact_s ?? 6.0,
    finaleStart: fs0,
    titleIn: fs0 + 0.5,
    subtitleIn: fs0 + 1.1,
    footerIn: fs0 + 1.6,
    end: o.end_s ?? 13.0,
  },
  bars: {
    landscapeAspect: 2.39, // 16:9 frame -> 2.39:1 picture
    portraitFraction: 0.035, // thin bars, fraction of frame height (9:16)
    introDuration: 0.6,
    retractDuration: 0.8,
  },
  // Callout anchor keyframes: x/y as fraction of the frame, linearly interpolated.
  // Replace with tracked player positions later.
  anchors: {
    landscape: [
      {t: 2.3, x: 0.42, y: 0.6},
      {t: 3.7, x: 0.5, y: 0.57},
      {t: 5.2, x: 0.58, y: 0.6},
    ] as Keyframe[],
    portrait: [
      {t: 2.3, x: 0.46, y: 0.58},
      {t: 3.7, x: 0.5, y: 0.56},
      {t: 5.2, x: 0.54, y: 0.58},
    ] as Keyframe[],
  },
  impactPoint: {
    landscape: {x: 0.52, y: 0.62} as Point,
    portrait: {x: 0.5, y: 0.6} as Point,
  },
  finale: {
    // fraction of frame width the SKY title fills
    titleWidth: {landscape: 0.66, portrait: 0.7},
    // vertical centre of the title (fraction of frame height)
    titleY: {landscape: 0.4, portrait: 0.36},
    subtitleY: {landscape: 0.8, portrait: 0.69},
    footerY: {landscape: 0.88, portrait: 0.755},
  },
};

export type SkyConfig = typeof config;
export type OverlayProps = {config: SkyConfig};
export const defaultProps: OverlayProps = {config};
