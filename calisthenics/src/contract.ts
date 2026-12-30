/** The frozen contract between the web shell and the Blood engine. The lead owns this file. Rules: docs/TRAINING_RULES.md */

export type Category = 'push' | 'pull' | 'core' | 'legs' | 'skill' | 'mobility'
export type Measure = 'Reps' | 'Seconds'
export type Side = 'Both' | 'Left' | 'Right'
export type Form = 'Clean' | 'Ok' | 'BrokeDown'
export interface Mastery { sets: number; target: number }
/** upFirst: the rep starts by going up, as in a pull-up or a bridge. Left out means it starts by going down. */
export interface Tempo { down: number; pause: number; up: number; top: number; upFirst?: boolean }
export interface Load { kind: 'None' | 'Weight' | 'Band'; amount: number }

/** The part of an exercise the engine needs. The engine ignores any other field. */
export interface Node { id: string; name: string; category: Category; level: number; equipment: string[]; measure: Measure; mastery: Mastery; perSide: boolean; requires: string[] }
export interface Exercise extends Node {
  muscles: { primary: string[]; secondary: string[] }
  setup: string[]; steps: string[]; breathing: string; tempo: Tempo | null
  mistakes: { fault: string; fix: string }[]; safety: string[]; warmUp: string[]; readyCheck: string[]
  easier: string[]; harder: string[]
}
export interface Checkpoint { label: 'Setup' | 'Eccentric' | 'Pause' | 'Lockout' | 'Common mistake'; startSec: number; endSec: number }
/** One exercise has at most one `embed-iframe` (online) and one `local-loop` or `drawing` (works offline). */
export interface Media {
  id: string; exerciseId: string; type: 'embed-iframe' | 'local-loop' | 'drawing'
  source: string; poster: string | null; title: string; author: string; authorUrl: string
  licence: string; licenceUrl: string; attribution: string; changes: string | null
  /** what the picture shows that differs from the written steps */ note?: string
  checkpoints: Checkpoint[]; checkedOn: string; reviewedBy: string | null
}
export type BlockKind = 'Straight' | 'Superset' | 'Circuit' | 'Emom' | 'Amrap' | 'Tabata'
export interface Item { exerciseId: string; measure: Measure; target: number; perSide: boolean; tempo: Tempo | null; restSec: number }
export interface Block { kind: BlockKind; rounds: number; durationSec: number; workSec: number; restSec: number; items: Item[] }
export interface Day { name: string; blocks: Block[] }
export interface Program { id: string; name: string; goal: string; level: number; daysPerWeek: number; equipment: string[]; days: Day[] }

export interface SetLog {
  id: string; sessionId: string; exerciseId: string; day: string; atMs: number; measure: Measure; value: number
  side: Side; tempo: Tempo | null; load: Load; /** 0 = not given */ rpe: number; form: Form; note: string
}
export interface SessionLog { id: string; programId: string; dayIndex: number; day: string; startedAtMs: number; endedAtMs: number; status: 'Done' | 'Stopped'; note: string }
export interface Override { exerciseId: string; state: 'Mastered' | 'Training'; atMs: number; reason: 'Baseline' | 'User' }
export interface CheckIn { day: string; sleep: number; soreness: number; energy: number; /** hurt or ill: the streak waits for seven days */ ill?: boolean }
export interface Settings { id: 'main'; theme: 'dark' | 'light' | 'system'; units: 'kg' | 'lb'; sound: boolean; haptics: boolean; autoRest: boolean; restSec: number; equipment: string[]; onboardedAt: number; safetyAcceptedAt: number; lastBackupAt: number; programId: string; programAt: number
  /** reward chests already opened */ chestsOpened: number; /** story scenes already read */ scenesRead: number; /** the look chosen from the opened chests, '' for the first one */ skin: string; frame: string; spark: string }
export interface Favourite { id: string; atMs: number }

// ---------- live session ----------
export type StepKind = 'GetReady' | 'Work' | 'Rest'
export interface Cue { atMs: number; sound: 'Tick' | 'Half' | 'Down' | 'Pause' | 'Up' | 'Top' }
export interface Step {
  kind: StepKind; block: BlockKind; blockIndex: number; itemIndex: number; round: number; rounds: number
  exerciseId: string; measure: Measure; target: number; side: Side; tempo: Tempo | null
  /** 0 = no clock: waits for Done */ durationMs: number; repMs: number; cues: Cue[]
  /** AMRAP only: everything in the round */ items: Item[]
  /** the step's own number, which a swap never changes */ uid: number
}
export interface Session {
  steps: Step[]; index: number; status: 'Ready' | 'Running' | 'Paused' | 'Finished'
  startedAtMs: number; stepStartedAtMs: number; /** 0 = no clock running */ endsAtMs: number; /** while paused */ leftMs: number
  /** EMOM: this minute's work is done */ done: boolean; /** AMRAP rounds finished */ roundsDone: number
}
export type SessionEvent = 'Start' | 'Tick' | 'Done' | 'RoundDone' | 'Skip' | 'Back' | 'Pause' | 'Resume' | 'Finish'
  | { AddRest: { sec: number } } | { Swap: { exerciseId: string; measure: Measure; target: number; perSide: boolean; tempo: Tempo | null } }
/** WorkEnded: ask the user to confirm the set at `index`. */
export type Effect = 'StepChanged' | 'SessionFinished' | { WorkEnded: { index: number } }

// ---------- replies ----------
export interface NodeState { id: string; state: 'Locked' | 'Training' | 'Mastered'; via: 'None' | 'Logs' | 'Override' | 'Implied'; available: boolean; early: boolean; percent: number; missing: string[] }
export type Action = 'EasierFirst' | 'EaseOff' | 'Start' | 'Deload' | 'NextExercise' | 'AddTempo' | 'Hold' | 'AddReps'
export type Reason = 'Locked' | 'CheckIn' | 'NoHistory' | 'Falling' | 'SixWeeks' | 'Mastered' | 'MasteredTop' | 'FormOrEffort' | 'Sore' | 'FewSets' | 'AllSetsMet'
export interface Suggestion { action: Action; reason: Reason; exerciseId: string; sets: number; target: number; measure: Measure; tempo: Tempo | null; lastValues: number[] }
export interface DayVolume { day: string; reps: number; seconds: number; sets: number; sessions: number }
export interface Best { exerciseId: string; measure: Measure; value: number; day: string; weight: number }
export interface Summary {
  days: DayVolume[]; weeks: { monday: string; reps: number; seconds: number; sets: number; days: number }[]; bests: Best[]
  streak: number; bestStreak: number; streakAlive: boolean; sessions: number; xp: number; level: number; /** total XP at which this level began */ levelXp: number; /** total XP at which the next begins */ nextLevelXp: number
  today: { mobilitySets: number; goal: number }; week: { trainingDays: number; goal: number }; trophies: { id: string; earned: boolean; day: string | null }[]
}
export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'M'
export interface Quest { id: 'check-in' | 'mobility' | 'new-move' | 'rest' | 'eight-sets' | 'weak-link' | 'effort' | 'three-days' | 'all-round' | 'record' | 'volume' | 'hold'; category: Category | null; done: number; goal: number; xp: number }
/** days: when each tier was reached, so its length is the tier */
export interface Medal { id: string; value: number; goals: number[]; days: string[]; secret: boolean }
/** Rules: docs/REWARDS.md */
export interface Board {
  xp: number; level: number; levelXp: number; nextLevelXp: number; rank: Rank; nextRank: Rank | null; /** mastered by logged sets */ skills: number; nextRankSkills: number
  stats: Record<Category, number>; path: Category | null
  streak: number; bestStreak: number; shields: number; /** last day on which training keeps the streak */ safeUntil: string | null
  comeback: 'No' | 'Waiting' | 'Earned'; trainedToday: boolean; recovery: boolean
  daily: Quest[]; weekly: Quest[]; weekDaysLeft: number; /** days with training so far; story scenes open by it */ trainingDays: number; /** earned so far */ chests: number; medals: Medal[]
  trial: { exerciseId: string; percent: number; opens: string[] } | null
}
export interface BackupData { settings: Settings[]; sets: SetLog[]; sessions: SessionLog[]; routines: Program[]; favourites: Favourite[]; overrides: Override[]; checkins: CheckIn[] }
export interface Backup { app: 'calisthenics'; schemaVersion: 1; exportedAt: number; data: BackupData }
export interface Problem { code: string; path: string; message: string }

/** op name -> [request data, reply data] */
export interface Ops {
  'content.check': [{ exercises: Node[]; programs: Program[] }, { problems: Problem[] }]
  'tree.states': [{ nodes: Node[]; logs: SetLog[]; overrides: Override[]; equipment: string[] }, { states: NodeState[] }]
  'place': [{ nodes: Node[]; equipment: string[]; pushUps: number; pullUps: number; hangSec: number; plankSec: number; squats: number }, { starts: { category: Category; exerciseId: string }[]; mastered: string[] }]
  'session.plan': [{ day: Day }, { session: Session; workSets: number; estimateSec: number }]
  'session.step': [{ session: Session; event: SessionEvent; nowMs: number }, { session: Session; effects: Effect[] }]
  'progress.summary': [{ nodes: Node[]; logs: SetLog[]; today: string }, Summary]
  'rewards.board': [{ nodes: Node[]; logs: SetLog[]; overrides: Override[]; checkins: CheckIn[]; equipment: string[]; today: string }, Board]
  'progress.suggest': [{ nodes: Node[]; logs: SetLog[]; overrides: Override[]; equipment: string[]; exerciseId: string; checkIn: CheckIn | null; today: string }, Suggestion]
  /** text is the whole file as the user picked it */
  'backup.check': [{ text: string }, { fromVersion: number; backup: Backup; counts: Record<string, number> }]
  'export.csv': [{ nodes: Node[]; logs: SetLog[] }, { csv: string }]
}
export type Op = keyof Ops
export type Reply<O extends Op> = { ok: true; data: Ops[O][1] } | { ok: false; error: Problem }
