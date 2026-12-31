import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { LOOK } from '../look.ts'
import { Body, Frame, openPack } from './body.ts'
import { Rig, type Pose } from './pose.ts'
import { COMBO, SHEETS, combo, keysOf, lasts, limb, when, type Strike } from './strikes.ts'

// The real body and the real solver, so this measures what is drawn and not what was typed.
const file = readFileSync(new URL('../../public/media/avatar/body.bin', import.meta.url)), body = new Body(openPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer)); body.shape(LOOK)
const rig = new Rig(body), DEG = 180 / Math.PI, moves = Object.keys(SHEETS) as Strike[]
function measure(pose: Pose) {
  const f = new Frame(body.names.length); rig.solve(pose, f); const at = (n: string) => f.pos[body.id[n]!]!.clone(), dir = (a: string, b: string) => at(b).sub(at(a)).normalize(), across = dir('armR', 'armL')
  const side = (s: 'L' | 'R') => {
    const w = at(`hand${s}`), palm = at(`f21${s}`).sub(w).cross(at(`f51${s}`).sub(w)).normalize(); if (palm.dot(at(`f33${s}`).sub(at(`f31${s}`))) < 0) palm.negate()
    const rest = body.joints[body.id[`f31${s}`]!]!.clone().sub(body.joints[body.id[`hand${s}`]!]!).applyQuaternion(f.rot[body.id[`hand${s}`]!]!)
    const thigh = dir(`thigh${s}`, `shin${s}`), shin = dir(`shin${s}`, `foot${s}`), toes = dir(`foot${s}`, `toe${s}`), knee = thigh.clone().sub(shin)
    return { palm, inward: palm.dot(across) * (s === 'L' ? -1 : 1), wrist: dir(`fore${s}`, `hand${s}`).angleTo(rest) * DEG, elbow: 180 - dir(`arm${s}`, `fore${s}`).angleTo(dir(`fore${s}`, `hand${s}`)) * DEG, knee: 180 - thigh.angleTo(shin) * DEG, foot: at(`foot${s}`), ball: at(`toe${s}`), yaw: Math.atan2(toes.x, toes.z) * DEG, off: Math.abs(((Math.atan2(knee.x, knee.z) - Math.atan2(toes.x, toes.z)) * DEG + 540) % 360 - 180) }
  }
  return { L: side('L'), R: side('R') }
}

for (const id of moves) for (const other of [false, true]) test(`${id}${other ? ', other side in front' : ''}: hands, elbows and knees are right in every drawing`, () => {
  const hit = limb(id, other)
  for (const { name, bones } of keysOf(id, other)) {
    const m = measure({ bones })
    for (const s of ['L', 'R'] as const) {
      const x = m[s], say = `${id} ${name} ${s}`, landing = hit === `hand${s}` && name === 'contact'
      assert.ok(x.wrist < 8, `${say}: wrist bent ${x.wrist.toFixed(0)} degrees`)
      const turning = hit === `hand${s}` && (name === 'go' || name === 'near')
      if (landing) assert.ok(x.palm.y < -.85, `${say}: a straight punch lands palm down`); else if (turning) assert.ok(x.palm.y < -.1 && x.inward > -.1, `${say}: on the way the palm goes from in to down, never up or out`); else assert.ok(x.inward > .35, `${say}: the palm faces out (${x.inward.toFixed(2)})`)
      assert.ok(x.elbow < 172, `${say}: elbow locked at ${x.elbow.toFixed(0)}`)
      if (x.ball.y < .06) { assert.ok(x.knee < 168, `${say}: standing knee locked at ${x.knee.toFixed(0)}`); if (x.knee < 158) assert.ok(x.off < 25, `${say}: knee ${x.off.toFixed(0)} degrees off its toes`) }
      assert.ok(x.ball.y > 0, `${say}: foot through the floor`)
    }
  }
})
test('round kick: the standing foot turns away before the kick lands', () => {
  assert.ok(measure({ bones: keysOf('round').find(k => k.name === 'contact')!.bones }).L.yaw > 55)
})
test('no hand turns over in one drawing', () => {
  for (const id of moves) { const k = keysOf(id); for (let i = 1; i < k.length; i++) for (const s of ['L', 'R'] as const) { const a = measure(k[i - 1]!)[s].palm, b = measure(k[i]!)[s].palm; assert.ok(a.angleTo(b) * DEG < 70, `${id} ${k[i - 1]!.name} to ${k[i]!.name} ${s}: ${(a.angleTo(b) * DEG).toFixed(0)}`) } }
})
test('every move starts and ends in one guard, so moves join up', () => {
  const first = new Vector3().copy(measure({ bones: keysOf('jab')[0]!.bones }).L.foot)
  for (const id of moves) for (const k of [keysOf(id)[0]!, keysOf(id).at(-1)!]) assert.ok(measure({ bones: k.bones }).L.foot.distanceTo(first) < .005, `${id} ${k.name}`)
})
test('the combination lands jab, then cross, at any speed', () => {
  for (const rep of [1.8, 2.4, 3]) { const { hits } = combo(COMBO, 0, rep); assert.ok(hits.jab! < hits.cross!); assert.equal(combo(COMBO, hits.jab! + .01, rep).name, 'contact'); assert.equal(combo(COMBO, hits.cross! + .01, rep).id, 'cross') }
  assert.ok(lasts(COMBO as never) <= 1.8, 'the shortest rep is 1.8 s'); for (const id of moves) assert.ok(when(SHEETS[id], 'contact') < lasts(SHEETS[id]))
})
