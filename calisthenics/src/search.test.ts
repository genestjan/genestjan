import assert from 'node:assert/strict'
import { test } from 'node:test'
import { search } from './search.ts'

const row = (id: string, name: string, category: 'push' | 'pull', primary: string[], equipment = ['floor']) => ({ id, name, category, equipment, muscles: { primary, secondary: [] } })
const rows = [row('wall', 'Wall push-up', 'push', ['Chest']), row('push', 'Push-up', 'push', ['Chest', 'Triceps']), row('chin', 'Chin-up', 'pull', ['Biceps'], ['pull-up-bar'])]
const ids = (q: string) => search(rows, q).map(r => r.id)

test('spelling of push-up does not matter, exact name comes first', () => { for (const q of ['pushup', 'Push Up', ' PUSH-UP ']) assert.deepEqual(ids(q).slice(0, 2), ['push', 'wall']) })
test('muscles and equipment are searched, all words must match', () => { assert.deepEqual(ids('triceps'), ['push']); assert.deepEqual(ids('bar biceps'), ['chin']); assert.deepEqual(ids('triceps bar'), []) })
test('empty, symbols and pattern characters are safe', () => { assert.equal(ids('').length, 3); assert.equal(ids('  -- ').length, 3); assert.deepEqual(ids('.*'), ['wall', 'push', 'chin']); assert.deepEqual(ids('zzz('), []) })
