import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, set } from './kit.mjs'

const engine = await newEngine()

test('export.csv quotes cells and defuses formulas', () => {
  const logs = [
    set({ note: '=HYPERLINK("http://x","y")', rpe: 8, tempo: { down: 3, pause: 1, up: 1, top: 0 }, load: { kind: 'Weight', amount: 2.5 } }),
    set({ id: 's2', atMs: 0, sessionId: '@cmd', exerciseId: '+who', note: 'Zoë 💪,\r\nline two' }),
  ]
  const { csv } = engine.call('export.csv', { nodes, logs })
  assert.equal(csv, [
    'local_day,utc_time,exercise,exercise_id,measure,value,side,tempo,load_kind,load_kg,rpe,form,note,session_id',
    '2026-03-02,00:00:00,,\'+who,Reps,12,Both,,None,0,,Clean,"Zoë 💪,\r\nline two",\'@cmd',
    '2026-03-02,08:00:00,Full push-up,push-up,Reps,12,Both,3-1-1-0,Weight,2.5,8,Clean,"\'=HYPERLINK(""http://x"",""y"")",a',
    '',
  ].join('\r\n'))
})
