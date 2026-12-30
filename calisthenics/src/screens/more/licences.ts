/** Licence texts that must travel with the app. The files in blood/ are copied unchanged from the pinned Blood release. */
import blood from './blood/LICENSE?raw'
import preact from '../../../node_modules/preact/LICENSE?raw'
import barlow from '../../brand/fonts/OFL-Barlow.txt?raw'
import orbitron from '../../brand/fonts/OFL-Orbitron.txt?raw'

export const LICENCES: [name: string, note: string, url: string, text: string | (() => Promise<{ default: string }>)][] = [
  ['Preact', 'Draws the screens. MIT licence.', 'https://github.com/preactjs/preact', preact],
  ['Blood', 'The training engine is written in Blood, and its runtime is inside the app. MIT licence.', 'https://github.com/anomalyco/blood', blood],
  ['Blood third-party notices', 'Work by others that Blood includes or derives from.', 'https://github.com/anomalyco/blood', () => import('./blood/THIRD-PARTY-NOTICES.md?raw')],
  ['Unicode', 'Character data used by Blood. Unicode License V3.', 'https://www.unicode.org/license.txt', () => import('./blood/UNICODE-LICENSE.txt?raw')],
  ['Barlow', 'The text font, cut down to basic characters. SIL Open Font License 1.1.', 'https://github.com/jpt/barlow', barlow],
  ['Orbitron', 'The number font, cut down to basic characters. SIL Open Font License 1.1.', 'https://github.com/theleagueof/orbitron', orbitron],
]
