// Which of them this code is for. Every file of a person (person.js and what it needs) runs twice: once as it stands, for Clover, and once more as its twin with ?claude behind its name (tools/twin.mjs), for Claude. There this file says 'claude'. In the same way ?vesper makes Vesper.
export const WHO = globalThis.__who ?? 'clover',
  CLAUDE = WHO === 'claude',
  VESPER = WHO === 'vesper',
  TUCKED = CLAUDE || VESPER; // TUCKED: her ears lie under her hair
