import type { Op, Ops, Problem, Reply } from '../contract.ts'

interface Exports {
  memory: WebAssembly.Memory
  engine_call(p: number, n: number, q: number, cap: number): number
  blood_alloc(n: number, align: number): number
  blood_free(p: number, n: number): void
  __wasm_call_ctors?(): void
  __blood_last_trap_ptr?(): number
}
export class EngineError extends Error {
  problem: Problem
  constructor(problem: Problem) { super(problem.message); this.name = 'EngineError'; this.problem = problem }
}
export interface Engine { call<O extends Op>(op: O, data: Ops[O][0]): Ops[O][1]; raw(bytes: Uint8Array): string; restarts(): number }

/** Runs the Blood engine. A crash retires the instance; we start a fresh one and try once more. */
export async function createEngine(source: BufferSource | Response | Promise<Response>): Promise<Engine> {
  let module: WebAssembly.Module
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) module = await WebAssembly.compile(source as BufferSource)
  else {
    const res = await (source as Response | Promise<Response>)
    if (!res.ok) throw new EngineError({ code: 'engine_missing', path: '', message: 'The training engine did not load.' })
    module = await WebAssembly.compile(await res.arrayBuffer())
  }
  let ex: Exports | null = null, restarts = 0, room = 65536
  const boot = () => { ex = new WebAssembly.Instance(module, {}).exports as unknown as Exports; ex.__wasm_call_ctors?.(); return ex }
  const enc = new TextEncoder(), dec = new TextDecoder()

  function once(input: Uint8Array): string {
    const e = ex ?? boot()
    const grab = (n: number) => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) throw new EngineError({ code: 'memory', path: '', message: 'There is not enough memory for this.' }); return p }
    const p = grab(input.length || 1)
    new Uint8Array(e.memory.buffer).set(input, p)
    let crashed = true
    try {
      for (;;) {
        const cap = room, q = grab(cap), n = e.engine_call(p, input.length, q, cap) >>> 0
        if (n <= cap) { const text = dec.decode(new Uint8Array(e.memory.buffer, q, n)); e.blood_free(q, cap); crashed = false; return text }
        e.blood_free(q, cap); room = n + (n >> 2)
      }
    } finally { if (!crashed) e.blood_free(p, input.length || 1) }
  }
  function raw(input: Uint8Array): string {
    for (let tries = 0; ; tries++) {
      try { return once(input) } catch (err) {
        if (!(err instanceof WebAssembly.RuntimeError)) throw err
        ex = null; restarts++ // never touch a crashed instance again
        if (tries) throw new EngineError({ code: 'crash', path: '', message: 'The training engine stopped. Your saved data is safe.' })
      }
    }
  }
  boot()
  return {
    raw, restarts: () => restarts,
    call(op, data) {
      const reply = JSON.parse(raw(enc.encode(JSON.stringify({ v: 1, op, data })))) as Reply<typeof op>
      if (!reply.ok) throw new EngineError(reply.error)
      return reply.data
    },
  }
}
