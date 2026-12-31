import type { Board, SetLog } from '../../contract.ts'
import { NODES, nameOf, node } from '../../content.ts'
import { ask, dayOf, state } from '../../state.ts'
import { foeNow } from '../../story.ts'
import { Bar, Count, Flame, Hex } from '../../ui/Game.tsx'
import { clock } from '../../ui/kit.tsx'
import { totals } from './log.ts'

/** What this workout earned: the board with it, less the board without it. The engine works out both. */
function earned(sessionId: string): { xp: number; board: Board; up: boolean } {
  const board = (logs: SetLog[]) => ask('rewards.board', { nodes: NODES, logs, overrides: state.overrides, checkins: state.checkins, today: dayOf() })
  const now = board(state.sets), was = board(state.sets.filter(s => s.sessionId !== sessionId))
  return { xp: Math.max(0, now.xp - was.xp), board: now, up: now.level > was.level }
}
export function Finish({ sets, sessionId, tookMs, note, onNote, onFinish, onEditLast }: { sets: SetLog[]; sessionId: string; tookMs: number; note: string; onNote(note: string): void; onFinish(note: string): void; onEditLast(): void }) {
  const t = totals(sets, id => !!node(id)?.perSide), { xp, board: b, up } = earned(sessionId), foe = foeNow()
  return <>
    <h1>Workout done</h1>
    {sets.length > 0 && <section class="panel hot won" aria-label="What you earned">
      <div class="row"><Hex size={72}>{b.level}</Hex><div style="flex:1"><p class="gain">+<Count to={xp} /> XP</p><b>{up ? `Level ${b.level}. You went up!` : `Level ${b.level}`}</b></div><span class="fire" aria-label={`Streak: ${b.streak} training ${b.streak === 1 ? 'day' : 'days'}`} role="img"><Flame size={34} on={b.streak > 0} /><b class="num">{b.streak}</b></span></div>
      <Bar value={(b.xp - b.levelXp) / Math.max(1, b.nextLevelXp - b.levelXp)} label={`Level ${b.level}`} />
      {foe && !foe.fallen && <><p class="row between"><b>{foe.keeper.name}</b><span class="num">{foe.left} left</span></p><Bar value={foe.left / foe.health} label={`${foe.keeper.name}: health left`} /></>}
    </section>}
    <p>{sets.length === 1 ? '1 set saved.' : `${sets.length} sets saved.`}</p>
    <dl class="totals">
      <div><dt>Sets</dt><dd class="num">{t.sets}</dd></div>
      <div><dt>Reps</dt><dd class="num">{t.reps}</dd></div>
      <div><dt>Hold seconds</dt><dd class="num">{t.seconds}</dd></div>
      <div><dt>Time</dt><dd class="num">{clock(tookMs)}</dd></div>
    </dl>
    {t.per.length > 0 && <section class="panel"><h2>By exercise</h2><ul class="per">{t.per.map(([id, x]) => <li><b>{nameOf(id)}</b><span class="soft">{x.sets} {x.sets === 1 ? 'set' : 'sets'}{x.reps ? `, ${x.reps} ${x.reps === 1 ? 'rep' : 'reps'}` : ''}{x.seconds ? `, ${x.seconds} s held` : ''}</span></li>)}</ul></section>}
    {sets.length > 0 && <button class="btn" onClick={onEditLast}>Edit last set</button>}
    <label class="field">Note about this workout<textarea rows={3} maxLength={500} value={note} onInput={e => onNote(e.currentTarget.value)} /></label>
    <button class="btn main big" onClick={() => onFinish(note.trim())}>Finish</button>
  </>
}
