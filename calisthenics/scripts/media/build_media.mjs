// Writes content/media.json, public/media and docs/VIDEO_SOURCES_MANIFEST.md from the verified video list and local clones of the art repositories.
// Usage, from calisthenics/: node scripts/media/build_media.mjs <folder holding the three clones>
// Only shapes (<path> d, fill-rule and transform) are copied out of the source SVGs, so no script or link can come with them.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const art = process.argv[2]
if (!art) { console.error('usage: node scripts/media/build_media.mjs <art folder>'); process.exit(2) }
const root = new URL('../../', import.meta.url).pathname, CHECKED = '2026-12-30'
const nodes = JSON.parse(readFileSync(join(root, 'content/progressions.json'), 'utf8')).exercises
const videos = JSON.parse(readFileSync(join(root, 'docs/research/youtube_verified.json'), 'utf8')).exercises

// ---------- online videos: the name used in the research file, and which candidate (0 = first) ----------
const RENAMED = { 'push-up': 'full push-up', dip: 'dips', 'scapular-pull': 'scapular pull', 'hanging-knee-raise': 'knee raise', 'hanging-leg-raise': 'leg raise', 'l-sit': 'full L-sit', squat: 'squat', 'pistol-squat': 'full pistol squat', 'single-leg-glute-bridge': 'single-leg bridge', 'frog-stand': 'crow / frog stand', 'shoulder-dislocate': 'shoulder dislocates', 'ankle-dorsiflexion': 'ankle dorsiflexion' }
/** Where a later candidate is about exactly this exercise, or is the shorter clip, going by its title. */
const PICK = { 'archer-pull-up': 1, 'hollow-hold': 1, 'pistol-squat': 1, 'nordic-curl': 1, 'wall-handstand': 1, 'frog-stand': 1, 'back-lever': 1, 'tuck-planche': 1, 'human-flag': 1, 'skin-the-cat': 1 }
const plain = s => s.replace(/[\u2013\u2014]/g, '-')
function youtube(n) {
  const name = RENAMED[n.id] ?? n.name, found = videos.find(v => v.exercise.toLowerCase() === name.toLowerCase())
  if (!found) throw new Error(`no video list for ${n.id}`)
  const c = found.candidates[PICK[n.id] ?? 0]
  // The research file has no channel for this one; this is what oEmbed answered on 2026-12-30.
  const channelUrl = c.videoId === 'foJ5wVhF7hc' ? 'https://www.youtube.com/@Calixpert' : c.channelUrl
  return { id: `${n.id}-yt`, exerciseId: n.id, type: 'embed-iframe', source: c.videoId, poster: null, title: plain(c.title), author: plain(c.channel), authorUrl: channelUrl,
    licence: 'Standard YouTube Licence', licenceUrl: 'https://www.youtube.com/static?template=terms', attribution: `${plain(c.title)} by ${plain(c.channel)} on YouTube`, changes: null, checkpoints: [], checkedOn: CHECKED, reviewedBy: null }
}

// ---------- offline: clips (CC BY 4.0) ----------
const CC_BY = { author: 'Robin Jüngerich', authorUrl: 'https://github.com/RobinJue/free-exercise-animations', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/', attribution: '© 2026 Robin Jüngerich · Exercise Animations · CC BY 4.0', changes: 'Converted from GIF to MP4' }
const LOOPS = {
  'push-up': 'chest/chest_push-up_body-weight', 'hanging-leg-raise': 'core/core_hanging-leg-raise_body-weight',
  'glute-bridge': 'legs/legs_glute-bridge_body-weight', 'single-leg-glute-bridge': 'legs/legs_single-leg-bridge-with-outstretched-leg_body-weight',
}

// ---------- offline: drawings (CC BY-SA 4.0) ----------
// Workout Guide: folder and the frames to show, in the order of the movement. One number = a hold.
const WG = {
  'wall-push-up': [1, 3], 'incline-push-up': [1, 3], 'knee-push-up': [3, 1], 'diamond-push-up': [3, 1], 'decline-push-up': [3, 1], 'pike-push-up': [3, 1], 'wall-handstand-push-up': [3, 1],
  'dead-hang': [1], 'negative-pull-up': [3, 1], 'chin-up': [3, 1], 'pull-up': [3, 1], plank: [1], 'hollow-hold': [1, 0, 'hollow-body-hold'], 'dead-bug': [3, 1], 'hanging-knee-raise': [3, 1],
  'l-sit': [1, 0, 'l-sit-hold'], 'dragon-flag': [3, 1], squat: [3, 1, 'bodyweight-squat'], lunge: [3, 1, 'forward-lunge'], 'assisted-pistol-squat': [3, 1], 'pistol-squat': [3, 1], 'calf-raise': [3, 1],
  'scapular-push-up': [1, 2], 'band-pull-apart': [3, 1], 'cat-cow': [1, 3, 'cat-cow-stretch'],
}
// Open Exercise Art: drawing names, and a title where the drawing shows only part of the movement.
// No frog stand: both drawings in the collection have straight arms, and our steps say to bend them.
const OEA = {
  'archer-push-up': ['archer-push-up'], 'one-arm-push-up': ['one-arm-push-up'], dip: ['dip'], 'scapular-pull': ['scapular-pull', 'the straight-arm hang'], 'inverted-row': ['inverted-row'],
  'archer-pull-up': ['archer-pull-up'], 'muscle-up': ['muscle-up', 'the finishing position'], 'side-plank': ['side-plank'], 'toes-to-bar': ['toes-to-bar'], 'tuck-l-sit': ['tuck-l-sit'],
  'bulgarian-split-squat': ['bulgarian-split-squat'], 'nordic-curl': [['nordic-curl', 'nordic-negative']], 'wall-handstand': ['wall-handstand'],
  'tuck-front-lever': ['tuck-front-lever'], 'skin-the-cat': ['skin-the-cat', 'one point of the turn'], 'tuck-back-lever': ['tuck-back-lever'], 'back-lever': ['back-lever'],
  'tuck-human-flag': ['tuck-human-flag'], 'human-flag': ['human-flag'], 'wrist-prep': ['wrist-prep', 'one kneeling wrist stretch'], 'wrist-extensor-lowering': ['wrist-extension', 'the seated position'],
  'deep-squat-hold': ['deep-squat-hold'], 'ankle-dorsiflexion': ['knee-to-wall-dorsiflexion'],
}
/** Shown under a picture that differs from the written steps. */
const RINGS = 'The picture shows a straight bar. Do this on rings, as the steps say.'
const NOTES = {
  'skin-the-cat': RINGS,
  'tuck-back-lever': RINGS,
  'back-lever': RINGS,
  'dragon-flag': 'The picture shows a stand. Lie on a bench and hold it behind your head, as the steps say.',
  'nordic-curl': 'The picture starts with the arms crossed. Keep your hands free and in front of your chest, ready to catch yourself.',
  'tuck-front-lever': 'In the picture the thighs point up, away from the chest. Hold your knees close to your chest, as the steps say.',
  'wrist-extensor-lowering': 'The picture shows two dumbbells. Use one weight, and help it up with your other hand.',
  'cat-cow': 'The picture shows the cat first, then the cow. The steps start with the cow.',
  'wall-handstand-push-up': 'The picture is drawn from behind and has no mat. Face the wall, chest towards it, and use a mat, as the steps say.',
}
const INK = '#14161d' // drawn dark on the light tile, in both themes
function shapes(file) {
  const svg = readFileSync(file, 'utf8'), box = /viewBox="([\d. -]+)"/.exec(svg)?.[1]
  const paths = [...svg.matchAll(/<path\b([^>]*)>/g)].map(([, a]) => {
    const get = k => new RegExp(`\\s${k}="([^"]*)"`).exec(a)?.[1], d = get('d'), rule = get('fill-rule'), move = get('transform')
    if (!d || !/^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\s-]+$/.test(d) || (move && !/^translate\([\d.\s,-]+\)$/.test(move))) throw new Error(`unexpected path in ${file}`)
    return `<path fill="${INK}"${rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${move ? ` transform="${move}"` : ''} d="${d}"/>`
  }).join('')
  if (!box || !paths) throw new Error(`no shapes in ${file}`)
  return { box, paths }
}
/** Fewer decimals, for the few drawings that would otherwise pass 60 KB. */
function rounded(d, places) {
  const num = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy, flag = /[\s,]*([01])/y
  return d.match(/[A-Za-z][^A-DF-Za-df-z]*/g).map(part => {
    const cmd = part[0], args = []
    let at = 1
    for (let i = 0; ; i++) {
      // The two flags of an arc are single digits and may touch what follows.
      const re = /a/i.test(cmd) && (i % 7 === 3 || i % 7 === 4) ? flag : num
      re.lastIndex = at
      const m = re.exec(part)
      if (!m) break
      at = re.lastIndex; args.push(String(+Number(m[1]).toFixed(places)))
    }
    if (part.slice(at).trim()) throw new Error(`cannot read the path near ${part.slice(0, 40)}`)
    return cmd + args.join(' ').replace(/ -/g, '-')
  }).join('')
}
const smaller = (svg, places) => svg.replace(/ d="([^"]*)"/g, (_, d) => ` d="${rounded(d, places)}"`)
/** One drawing as it is, or two side by side: start on the left, end on the right. */
function drawing(files) {
  const parts = files.map(shapes)
  if (parts.length === 1) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${parts[0].box}">${parts[0].paths}</svg>\n`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 512">${parts.map((p, i) => `<svg x="${i * 528}" width="512" height="512" viewBox="${p.box}">${p.paths}</svg>`).join('')}<path stroke="#8a93a6" stroke-width="3" d="M520 40V472"/></svg>\n`
}
const WG_CREDIT = { author: 'Bryl Lim, based on Everkinetic', authorUrl: 'https://github.com/bryllim/workout-guide', attribution: 'Workout Guide by Bryl Lim (bryllim.com), based on Everkinetic (github.com/everkinetic/data), CC BY-SA 4.0' }
const OEA_CREDIT = { author: 'Alex Mollard', authorUrl: 'https://github.com/AlexMollard/Open-Exercise-Art', attribution: 'Exercise illustrations: Open Exercise Art / Alex Mollard, CC BY-SA 4.0 (AI-generated, human-reviewed by its author)' }
const BY_SA = { licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' }

mkdirSync(join(root, 'public/media/by-sa'), { recursive: true })
function offline(n) {
  const base = { exerciseId: n.id, poster: null, title: n.name, checkpoints: [], checkedOn: CHECKED, reviewedBy: null }
  const order = m => ({ id: m.id, exerciseId: m.exerciseId, type: m.type, source: m.source, poster: m.poster, title: m.title, author: m.author, authorUrl: m.authorUrl, licence: m.licence, licenceUrl: m.licenceUrl, attribution: m.attribution, changes: m.changes, ...(m.note && { note: m.note }), checkpoints: m.checkpoints, checkedOn: m.checkedOn, reviewedBy: m.reviewedBy })
  if (LOOPS[n.id]) {
    const gif = join(art, 'free-exercise-animations/exercises', LOOPS[n.id], `${LOOPS[n.id].split('/')[1]}_man.gif`)
    const mp4 = join(root, `public/media/${n.id}.mp4`), jpg = join(root, `public/media/${n.id}.jpg`)
    if (!existsSync(mp4)) execFileSync('ffmpeg', ['-v', 'error', '-i', gif, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4])
    if (!existsSync(jpg)) execFileSync('ffmpeg', ['-v', 'error', '-i', gif, '-frames:v', '1', '-q:v', '6', jpg])
    return order({ ...base, ...CC_BY, id: `${n.id}-loop`, type: 'local-loop', source: `media/${n.id}.mp4`, poster: `media/${n.id}.jpg` })
  }
  let files, credit, changes, title = n.name
  if (WG[n.id]) {
    const [a, b, folder = n.id] = WG[n.id], frames = b ? [a, b] : [a]
    files = frames.map(f => join(art, 'workout-guide/packages/workout-guide/assets', folder, `frame-${f}.svg`)); credit = WG_CREDIT
    changes = frames.length > 1 ? `Frame ${a} (start) and frame ${b} (end) placed side by side; recoloured from white to dark` : `Frame ${a} only; recoloured from white to dark`
    if (frames.length > 1) title = `${n.name}: start and end`
  } else if (OEA[n.id]) {
    const [names, part] = OEA[n.id], list = [names].flat()
    files = list.map(s => join(art, 'Open-Exercise-Art/svg', `${s}.svg`)); credit = OEA_CREDIT
    changes = list.length > 1 ? 'Two drawings placed side by side; recoloured dark' : 'Recoloured dark'
    if (list.length > 1) title = `${n.name}: on the way down and at the bottom`
    if (part) title = `${n.name}: ${part}`
  } else return null
  let out = drawing(files)
  for (const places of [2, 1]) if (Buffer.byteLength(out) > 60_000) out = smaller(drawing(files), places)
  if (Buffer.byteLength(out) > 60_000) throw new Error(`${n.id}.svg is over 60 KB`)
  writeFileSync(join(root, `public/media/by-sa/${n.id}.svg`), out)
  return order({ ...base, ...credit, ...BY_SA, id: `${n.id}-drawing`, type: 'drawing', source: `media/by-sa/${n.id}.svg`, title, changes, note: NOTES[n.id] })
}

const media = nodes.flatMap(n => [youtube(n), offline(n)].filter(Boolean))
writeFileSync(join(root, 'content/media.json'), JSON.stringify(media, null, 2) + '\n')
writeFileSync(join(root, 'public/media/by-sa/LICENCE.txt'), `The drawings in this folder are licensed under Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).
https://creativecommons.org/licenses/by-sa/4.0/
Our changes to them (recolouring, and placing two positions side by side) are offered under the same licence.

Who made which file is listed in the app and in content/media.json:
- Workout Guide by Bryl Lim (https://bryllim.com), https://github.com/bryllim/workout-guide, commit aac599224bb9780305239607ef98540b7e0ce389,
  based on Everkinetic (https://github.com/everkinetic/data).
- Open Exercise Art by Alex Mollard, https://github.com/AlexMollard/Open-Exercise-Art, commit 8d996e27802000873ac6d51f052a6e68a3033e5e.
  These drawings are AI-generated.

The licence text follows.

${readFileSync(join(art, 'Open-Exercise-Art/LICENSE-ARTWORK.md'), 'utf8').replace(/^[\s\S]*?(?=## creative commons|# Attribution-ShareAlike)/i, '')
  // Their copy repeats the end of section 7(b) in the middle of a word; the official text does not.
  .replace(/(this Public License\.)t stated herein[^\n]*/, '$1')}`)
const cell = t => t.replaceAll('|', '\\|').replaceAll('[', '\\[').replaceAll(']', '\\]')
const rows = nodes.map(n => {
  const v = media.find(m => m.exerciseId === n.id && m.type === 'embed-iframe'), o = media.find(m => m.exerciseId === n.id && m.type !== 'embed-iframe')
  return `| ${n.name} | [${cell(v.title)}](https://www.youtube.com/watch?v=${v.source}) | [${cell(v.author)}](${v.authorUrl}) | ${o ? (o.type === 'drawing' ? `drawing (${o.author.startsWith('Alex') ? 'Open Exercise Art' : 'Workout Guide'})` : 'loop (Exercise Animations)') : 'none: written steps'} |`
})
writeFileSync(join(root, 'docs/VIDEO_SOURCES_MANIFEST.md'), `# Video and media sources

Generated by \`scripts/media/build_media.mjs\` from \`content/media.json\`. Do not edit by hand.

**No person has watched any of these videos yet.** They were picked by title and channel, so the choice is provisional.
Each one needs a human look (form, length, camera angle, age and region limits) before release; until then
\`reviewedBy\` is empty and there are no checkpoints.

Checked ${CHECKED} with YouTube's oEmbed address, which shows that a video exists and may be embedded, nothing more.
Run it again with \`node scripts/media/check_media_health.mjs\`. No video has been played on the build machine,
where YouTube's pages are blocked: the player is tested against a stand-in for YouTube's player page.

Online playback is \`embed-iframe\` only, under the standard YouTube licence, owned by the channel. Nothing from YouTube is stored.
Titles and channel names are as recorded, with long dashes written as hyphens.

## Player rules (read 2026-12-30)

Sources: [required minimum functionality](https://developers.google.com/youtube/terms/required-minimum-functionality),
[developer policies](https://developers.google.com/youtube/terms/developer-policies),
[player parameters](https://developers.google.com/youtube/player_parameters).

| Feature in the brief | What the app does |
|---|---|
| Offline playback or caching | None: not allowed without YouTube's written approval |
| Captions or cues drawn over the video | None: everything sits beside or below the player |
| Mirror / flip | None: treated as not allowed ("modify, build upon, or block any portion"), our reading |
| Speed, loop a section, jump back, sound | Messages to the player (\`postMessage\`), with our buttons outside it, once it answers |
| Autoplay | Only after the user taps play |
| Size | 16:9, never under 200 x 200 px |
| Referer header | Sent (\`strict-origin-when-cross-origin\`) |
| Contacting YouTube | Nothing before the tap: no frame or thumbnail. No YouTube script at all |
| Leaving the app | No link to a video or channel; YouTube's own title and logo inside the player remain |

Mirror and offline playback exist only for our own or openly licensed clips.

## Per exercise

| Exercise | Online video | Channel | Offline |
|---|---|---|---|
${rows.join('\n')}
`)
const off = media.filter(m => m.type !== 'embed-iframe')
console.log(`media: ${media.length} entries; offline ${off.filter(m => m.type === 'local-loop').length} loops, ${off.filter(m => m.type === 'drawing').length} drawings; none for ${nodes.filter(n => !off.some(m => m.exerciseId === n.id)).map(n => n.id).join(', ')}`)
