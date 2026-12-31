import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOK, cleanLook } from './look.ts'

test('a character inside the limits is kept as it is, and none stays none', () => {
  assert.deepEqual(cleanLook(LOOK), LOOK)
  for (const v of [null, undefined, 0, '', 'x']) assert.equal(cleanLook(v), null)
})
test('stored values can neither pick another file nor bend the body out of shape', () => {
  const l = cleanLook({ ...LOOK, hair: '../../body', frame: 9, muscle: NaN, weight: -7, face: ['a', 2, -1], skin: 'red;', sliders: { 'nose-wide': 40, 'NOSE/..': 1, neck: 'x' }, drawn: { size: 90, sharp: -2, brow: Infinity } })!
  assert.equal(l.hair, LOOK.hair); assert.equal(l.frame, 1); assert.equal(l.muscle, 0); assert.equal(l.weight, -1)
  assert.deepEqual(l.face, [1, 1, 0]); assert.equal(l.skin, LOOK.skin); assert.deepEqual(l.sliders, { 'nose-wide': 1, neck: 0 }); assert.deepEqual(l.drawn, { size: 2, sharp: 0, brow: 1 })
  assert.deepEqual(cleanLook({}), { ...LOOK, muscle: 0, weight: 0, height: 0, sliders: {}, face: LOOK.face.map((n, i) => (i ? n : 1)) })
})
