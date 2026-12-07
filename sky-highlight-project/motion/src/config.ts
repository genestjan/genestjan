// Single source of truth for all text, colours, timing and anchor data.
// Edit here (or pass a partial override via the `config` composition prop).

import override from './timing.override.json';

export type Keyframe = {t: number; x: number; y: number}; // t in seconds, x/y as fraction of frame
export type Point = {x: number; y: number};

const o = override as Partial<Record<'impact_s' | 'finale_start_s' | 'end_s' | 'silver_hold_end_s' | 'flip_start_s' | 'flip_end_s' | 'boom_start_s' | 'boom_hit_s', number>>;
const fs0 = o.finale_start_s ?? 7.5;

export const config = {
  fps: 60,
  text: {
    badge: 'DISTRICT 10 • GSCAA',
    athlete: 'SKY',
    team: 'SPED RANGERS',
    fullName: 'SHAN KYLE YUAN L. RAMIREZ', // first letters of the first three words spell SKY (highlighted)
    surname: 'RAMIREZ',
    position: 'LEFT WING / STRIKER', // '' hides it
    signature: 'Shan Ramirez #5',
    footerLine: '#5 • SPED RANGERS • DISTRICT 10',
    badgeCard: 'GSCAA',
    // GSCAA = General Santos City Athletic Association (reference only, not rendered)
    footerLong: 'General Santos City Athletic Association',
    number: '5', // jersey number, shown as "#5" in the callout; set '' to hide
  },
  colors: {
    // Kit: black with neon-green leopard print (sampled from the jersey)
    primary: '#121214', // kit black
    accent: '#A6F03C', // neon green
    secondary: '#739C32', // sampled darker green, for gradients
    ink: '#FFFFFF',
    panel: 'rgba(14,14,16,0.88)',
    // card palette
    cardInk: '#262c3b',
    cardGreen: '#5C8E1A', // readable green for initials on the light card
    gold1: '#B8902F',
    gold2: '#F1D98A',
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
    end: o.end_s ?? 15.0,
    silverHoldEnd: o.silver_hold_end_s ?? 11.0,
    flipStart: o.flip_start_s ?? 11.0, // silver card flips away; its final shine ends here
    flipEnd: o.flip_end_s ?? 11.5,
    boomStart: o.boom_start_s ?? 11.5, // BOOM card visible from here
    boomHit: o.boom_hit_s ?? 11.6, // BOOM! pops in
    externalFlip: true, // true: the compositor flips the cards (silver stays flat until flipEnd; BOOM layers drawn from flipStart, unflipped)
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
  // Kinetic word block (before the snap). x/y = centre as fraction of frame, placed clear of the tracked subject and the callout tag.
  kinetic: {
    text: 'WATCH THIS',
    in: 4.0,
    out: 5.3,
    portrait: {x: 0.5, y: 0.155, size: 168},
    landscape: {x: 0.25, y: 0.45, size: 172},
  },
  impactPoint: {
    landscape: {x: 0.52, y: 0.62} as Point,
    portrait: {x: 0.5, y: 0.6} as Point,
  },
  // Comic-pop BOOM card (same card rectangle as the silver card). Design units: 1000 x 1400.
  boom: {
    word: 'BOOM!',
    width: 790, // BOOM! lettering width
    baselineY: 400, // vertical centre of the lettering (top of the card)
    burstRadius: 440,
    tilt: -8, // degrees
    nameWidth: 780, // RAMIREZ width
    nameBaselineY: 1205,
    firstSize: 112, // "SKY" above the surname
    nameTilt: -5,
    crestSize: 98,
    headshotSize: 190, // colour headshot badge diameter (design units, ~25% of card width)
    headshotX: 150, // badge centre
    headshotY: 150,
  },
  // Holographic trading card (finale). Sizes are in card design units: the card is 1000 wide x 1400 tall.
  card: {
    ghostOpacity: 0.85, // B&W ghost portrait (high contrast so he is recognisable)
    faceWash: 0.3, // white wash over the see-through card interior (0 = fully clear)
    posterBackground: '', // optional plate in public/ behind the PosterCard; '' = neutral light-grey gradient
    playerImage: '', // optional cut-out in public/ (used by PosterCard only), e.g. 'player.png'
    titleWidth: 780, // big foil SKY width
    titleBaselineY: 1090,
    signatureTop: 438, // signature sits in the left column under the swatches
    swatchTop: 392,
    numberCap: 220, // big foil "5" cap height
    fullNameSize: 34,
    fullNameGap: 96, // distance from the top of the big SKY up to the full-name line

    positionSize: 28,
    signatureSize: 60,
    footerLineSize: 30,
    nameSize: 72,
    badgeSize: 46,
    crestHeight: 118,
    holoSpeed: 220, // border shimmer speed, design units / s
    shineDuration: 0.9, // the final shine ends exactly at timing.flipStart
  },
};

export type SkyConfig = typeof config;
export type OverlayProps = {config: SkyConfig};
export const defaultProps: OverlayProps = {config};
