import {loadFont as loadBarlow} from '@remotion/google-fonts/BarlowCondensed';
import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadBangers} from '@remotion/google-fonts/Bangers';
import {loadFont as loadVibes} from '@remotion/google-fonts/GreatVibes';

export const barlow = loadBarlow('normal', {weights: ['500', '600', '700', '800'], subsets: ['latin']});
export const anton = loadAnton('normal', {weights: ['400'], subsets: ['latin']});
export const vibes = loadVibes('normal', {weights: ['400'], subsets: ['latin']});

export const LABEL_FONT = barlow.fontFamily;
export const DISPLAY_FONT = anton.fontFamily;
export const SCRIPT_FONT = vibes.fontFamily;
export const bangers = loadBangers('normal', {weights: ['400'], subsets: ['latin']});
export const COMIC_FONT = bangers.fontFamily;
