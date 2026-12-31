/** The light of a place. One choice colours the lit side, the shadows, the bright edge and the air, so that everybody in a picture stands in the same room. */
export interface Mood {
  sun: string; shade: string; rim: string
  /** how bright the edge is when nobody burns */ edge: number
  /** how much of the shadow's colour gets into skin, 0 to 1 */ dusk: number
  /** where the light stands: height, and how far in front. Less in front leaves more of the face in shadow */ high: number; front: number
  /** what the bottom of the picture sinks into, and the haze in the corner the light comes from */ ground: string; air: string
  /** a shaft of light across the room, 0 to 1 */ shaft?: number
}
export const MOODS = {
  /** Under the open Well. */ sky: { sun: '#f4f3ff', shade: '#5a55cc', rim: '#5fe0ff', edge: .55, dusk: .30, high: .55, front: .62, ground: '#4a3f8a', air: '#1a1650' },
  /** He burns: the night turns blue and so does he. */ power: { sun: '#e6f1ff', shade: '#3f58dc', rim: '#7feaff', edge: .8, dusk: .46, high: .5, front: .55, ground: '#2f3aa0', air: '#0e2a66' },
  /** Dado's gym: one lamp, low and warm. */ gym: { sun: '#ffe9c9', shade: '#7a4a86', rim: '#ffb765', edge: .75, dusk: .26, high: .75, front: .50, ground: '#4d2f45', air: '#5a3414', shaft: 1 },
  /** A landing in Block Nine, morning light through dirty glass. */ block: { sun: '#e9ecff', shade: '#5560b4', rim: '#b9c8ff', edge: .55, dusk: .28, high: .7, front: .52, ground: '#3a3a72', air: '#2c3c80', shaft: .9 },
  /** The gym under water, dusk through the broken roof. */ hall: { sun: '#e9e6f6', shade: '#55508f', rim: '#a9b4ff', edge: .7, dusk: .32, high: .72, front: .52, ground: '#3a4470', air: '#2c1c58', shaft: .45 },
  /** The stairs, lit from the Well. */ stairs: { sun: '#d6cdfb', shade: '#4a3fae', rim: '#c79bff', edge: .8, dusk: .36, high: .8, front: .35, ground: '#241a5c', air: '#3a1a6a', shaft: .7 },
  /** After it is over. */ calm: { sun: '#dfe4ff', shade: '#4a55a8', rim: '#8fb0ff', edge: .5, dusk: .32, high: .6, front: .50, ground: '#262a66', air: '#141c4c' },
} satisfies Record<string, Mood>
export type MoodId = keyof typeof MOODS
