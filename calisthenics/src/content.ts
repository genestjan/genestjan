import type { Exercise, Media, Node, Program } from './contract.ts'
import graph from '../content/progressions.json'
import media from '../content/media.json'
import programs from '../content/programs.json'

const files = import.meta.glob<Exercise[]>('../content/exercises/*.json', { eager: true, import: 'default' })
export const EXERCISES: Exercise[] = Object.values(files).flat()
export const NODES = graph.exercises as Node[]
export const PROGRAMS = programs as Program[]
export const MEDIA = media as Media[]
const byId = new Map(EXERCISES.map(e => [e.id, e])), nodeById = new Map(NODES.map(n => [n.id, n]))
export const exercise = (id: string) => byId.get(id)
export const node = (id: string) => nodeById.get(id)
export const nameOf = (id: string) => nodeById.get(id)?.name ?? id
/** The clip that needs a connection, and the one that does not. */
export const onlineClip = (id: string) => MEDIA.find(m => m.exerciseId === id && m.type === 'embed-iframe')
export const offlineClip = (id: string) => MEDIA.find(m => m.exerciseId === id && m.type !== 'embed-iframe')
