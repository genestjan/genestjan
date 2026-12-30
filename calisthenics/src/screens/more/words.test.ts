import test from 'node:test'
import assert from 'node:assert/strict'
import type { SetLog } from '../../contract.ts'
import { needsBackup, refusal, size } from './words.ts'

test('a refusal names the row the way a person counts', () => {
  assert.equal(refusal({ code: 'bad_value', path: 'data.sets[3].value', message: 'Too big.' }), 'Too big. It is set number 4, at “value”.')
  assert.equal(refusal({ code: 'not_json', path: '', message: 'Not readable.' }), 'Not readable.')
  assert.equal(refusal({ code: 'bad_backup', path: 'data.checkins', message: 'Damaged.' }), 'Damaged. It is in the list of check-ins.')
})

test('the reminder needs both an old backup and ten newer sets', () => {
  const day = 86_400_000, sets = (n: number, atMs: number) => Array.from({ length: n }, () => ({ atMs }) as SetLog)
  assert.equal(needsBackup(day, sets(10, 2 * day), 32 * day), true)
  assert.equal(needsBackup(day, sets(9, 2 * day), 32 * day), false)
  assert.equal(needsBackup(day, sets(10, 2 * day), 31 * day), false)
  assert.equal(needsBackup(5 * day, sets(10, 2 * day), 40 * day), false)
  assert.equal(size(3 * 1024 * 1024), '3.0 MB')
})
