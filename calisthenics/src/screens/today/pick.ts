/** The program just chosen. It is kept until the app closes; after a workout, the history takes over. */
export let picked: { programId: string; atMs: number } | null = null
export const pick = (programId: string) => { picked = { programId, atMs: Date.now() } }
