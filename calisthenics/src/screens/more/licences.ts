/** Licence texts that must travel with the app. */
import preact from '../../../node_modules/preact/LICENSE?raw'
import barlow from '../../brand/fonts/OFL-Barlow.txt?raw'
import orbitron from '../../brand/fonts/OFL-Orbitron.txt?raw'

const mit = (who: string) => `MIT License

Copyright (c) ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`

export const LICENCES: [name: string, note: string, url: string, text: string][] = [
  ['Preact', 'Draws the screens. MIT licence.', 'https://github.com/preactjs/preact', preact],
  ['Blood', 'The training engine is written in Blood, and its runtime is inside the app. MIT licence.', 'https://github.com/anomalyco/blood', mit('2026 Anomaly')],
  ['Barlow', 'The text font, cut down to basic characters. SIL Open Font License 1.1.', 'https://github.com/jpt/barlow', barlow],
  ['Orbitron', 'The number font, cut down to basic characters. SIL Open Font License 1.1.', 'https://github.com/theleagueof/orbitron', orbitron],
]
