import {loadFont as loadBarlow} from '@remotion/google-fonts/BarlowCondensed';

export const barlow = loadBarlow('normal', {weights: ['500', '600', '700', '800'], subsets: ['latin']});


export const LABEL_FONT = barlow.fontFamily;
