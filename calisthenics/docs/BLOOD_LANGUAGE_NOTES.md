# Blood language notes

**Checked on the installed 0.0.28 (2026-12-30).** Build tried and used here:
`blood build engine --emit cdylib --target wasm32-unknown-unknown --opt z -o engine.wasm`

| Claim | Result |
|---|---|
| `engine_call(input: [u8], mut out: [u8]) -> u32` with a retry when the buffer is small | Works, 0 imports |
| `std.json` encode and decode on WebAssembly | Works, including accents, emoji and missing optional fields |
| Decimal round trip | 10 of 10 exact, including very large and very small values |
| Whole number `-9007199254740991` | Exact |
| A trap | Throws `RuntimeError`; the instance then refuses every call; a fresh instance works |
| Size with `--opt z` | 110,226 bytes raw, 56,700 gzipped (smoke module only) |
| Speed and memory | About 4.4 microseconds per small call; memory flat at 1,114,112 bytes after 20,000 calls |
| Whole decimals | Encoded as `1.0`, which JavaScript reads as `1` |

Everything below was read from source, not run, unless the table above covers it. File references
are to `anomalyco/blood` at `520e7e4f`, which is newer than the 0.0.28 release.


## 0. Verdict at a glance

- Use Blood as a headless engine: `wasm32-unknown-unknown`, `--emit cdylib`, zero host imports, JSON over `(ptr,len)`.
- Write the UI in HTML/JS. Do not use `pkg/ui` + `ui.web` for this app (section 7).
- State, time, IDs and persistence live in JS.

## 1. Version, install, CLI

- Clone: commit `520e7e4f7fc1d6682c532f8a6bb3399dbdeed0a1` (2026-12-30). `git describe --tags` printed no tag, so this is not the v0.0.28 release tree. The skill says the v0.0.28 snapshot matches its syntax (skills/blood/SKILL.md:17); APIs may still differ from the installed v0.0.28.
- v0.0.28 release archives were built from `c3b7430d145e...` (releases/v0.0.28.md, "Assets" footer near the end).
- Pre-alpha, no back-compat before 1.0; `std.crypto`/BLAKE3/TLS unaudited (skills/blood/SKILL.md:15, .github/SECURITY.md).

### Install
- Installer: `tools/install/install.sh`, into `~/.blood`, then `export PATH="$HOME/.blood/bin:$PATH"` (skills/blood/SKILL.md:150-151). Linux x86-64-v3, glibc 2.27+.
- Manual verified archive install with SHA256SUMS (skills/blood/SKILL.md:155-203). Keep `blood` and `std-store` together.
- Clang 16+ required, `$BLOOD_CC` selects it (skills/blood/SKILL.md:113).
- Wasm links also need a wasm32-capable clang and `wasm-ld` (docs/targets.md:46). `$BLOOD_WASM_LD` overrides; otherwise `wasm-ld-23`, then older versioned, then `wasm-ld` (compiler/drive_core/toolchain/link_toolchain.blood:38-44). CI uses clang-23 + lld-23 (.github/workflows/ci.yml:1554-1561); site deploy uses distro `clang lld` (.github/workflows/deploy-site.yml:77-90).
- Old known issue: wasm32 link could fail on Ubuntu 24.04 (#307, releases/v0.0.20.md:28). No fix note found in releases/.
- Toolchain pin: `toolchain: "0.0.28"` in package.blood (docs/guide/packages.md:67-69).

### Commands
| Command | Flags (compiler/drive/cli_parse.blood) |
|---|---|
| `blood new [PATH]` | `--name PKG --lib --workspace` (:74) |
| `blood check [PATH\|SYM...]` | `--offline` (:91) |
| `blood lint [NAME\|FILE...]` | `--fix [--dry-run]`, `--dead [--entry NAME]` (:92) |
| `blood test [TARGET...]` | `-k`, `--exact`, `--tag`, `--skip-tag`, `-x`, `--all-reaching`, `--list`, `--dev\|--release`, `--seed/--seeds/--fuzz/--replay`, `--trials`, `--engine vm\|native`, `--trace`, `--timeout`, `--show-output`, `--update`, `--slowest` (:93). **No `--target`.** |
| `blood build [ENTRY] [-o OUT]` | `--dev\|--release`, `--emit exe\|dylib\|cdylib\|staticlib\|ir`, `--opt 0\|1\|2\|3\|s\|z`, `--lto`, `--symbols`, `--emit-header`, `--target`, `--wasm-stack-size BYTES`, `--offline` (:96) |
| `blood run [ENTRY\|FILE.blood] [-- ARGS]` | `--dev\|--release`, `--symbols`, `--target`, `--offline` (:97) |
| `blood lsp` | `--stdio` (:81-82) |

- Global: `--db DIR`, `--json`, `--frozen`, `--read-only-store`, `--all-errors` (skills/blood/SKILL.md:146).
- `check`/`build` never edit files; `test --update` can (skills/blood/SKILL.md:134).
- Exit 2 when a test filter matches nothing (docs/guide/testing.md:46).
- **Formatter: there is none.** `blood fmt` answers "formatting is not implemented yet" (compiler/drive/cli_parse.blood:1544). No LSP formatting handler found under compiler/drive/lsp.
- `blood new` writes package.blood, main.blood, .gitignore (ignores `.blood/`), .gitattributes, AGENTS.md (compiler/drive/cli/new.blood:128-180, 755-780). Generated manifest has no `caps` (:130).
- Inner loop `blood test`; finish with `blood check` + `blood lint` (skills/blood/SKILL.md:11-12).

## 2. Syntax cheat-sheet

Rules (skills/blood/SKILL.md:19-45; docs/guide/language.md): no imports; `namespace a.b`; `//` only; no `;`; no `as` (use `.to_u64()`); no `+` on strings; `let` is mutable; no `let mut`.

Structs, enums, match, failures (skills/blood/examples/tour.blood):
```blood
@derive(Copy)
pub enum Shape { Circle { r: u64 }, Rect { w: u64, h: u64 }, Empty }

pub fn area(s: Shape) -> u64 {
    match s { .Circle(r) => 3 * r * r, .Rect { w, h } => w * h, .Empty => 0 }
}

pub fn checked(n: u64) -> u64 fails { TooBig } {
    if n > 100 { fail TooBig { n } } else { n * 2 }
}

test "failures" {
    assert checked(5)? == 10
    assert (checked(500) catch { TooBig { n } => n }) == 500
}
```
- `?` propagates, `??` defaults, `catch` must cover all or end `_ => ?` (skills/blood/references/language.md:218-239).
- `if x is .Some(v)`, `let .Some(v) = x else { return }` (skills/blood/SKILL.md:38).
- Loops: `for i in 0..n`, `while`, `loop (i: u64 = 0) { ... continue(i + 1) }` (docs/guide/language.md "Loops").

Struct with update syntax (skills/blood/examples/tour.blood):
```blood
@derive(Copy)
pub struct Point { x: i64, y: i64 }

pub fn moved(p: Point, dx: i64) -> Point { Point { x: p.x + dx, ..p } }
```

Vec / Map (composed from signatures at skills/blood/SKILL.md:67-74, not copied, not compiled):
```blood
let v: Vec<i64> = [3, -1, 2]
v.sort()
v.push(4)
let first = v.get_view(0)            // Option<view T>; v[i] traps if out of range
let m = Map.new<str, u64>()
m.insert("a", 1)
let x = m.lookup("a") ?? 0
```
Strings: `"hi $name (${n + 1})"`, `s.push(t)`, `std.text.join("a,b,c".split(","), "-")`; bytes via `std.bytes.Bytes` (`push_str`, `push_u64`, `to_str()?`) (docs/guide/bytes.md:13).

Closures: `xs.filter { x => x.ok }`, `v.sort_by { a, b => b.n.cmp(a.n) }`. Stored closures (`fn(T) -> R`) cannot capture (skills/blood/references/language.md:301-357).

Tests (docs/guide/testing.md:3-19): `test "name" { assert ... }`; `test "rt" (seed: u64) {...}` runs seeds 0-7; put them in `*_tests.blood`.

Property test (docs/guide/testing.md:52-58; `verify` in `test_deps`):
```blood
test "zigzag" {
    verify.property(seed: 494, trials: 200) { mut t =>
        let bits = t.draw<u64>()
        zigzag_decode(zigzag_encode(bits)) == bits
    }
}
```
Model checking (pkg/verify/model_tests.blood:186-196, 434-441):
```blood
impl verify.Model<CommitState, CommitAct> for CommitModel {
    fn init(m: Self, mut out: Vec<CommitState>) { out.push(CommitState { parts: 0u32, coord: 0u8 }) }
    fn actions(m: Self, s: CommitState, mut out: Vec<CommitAct>) { commit_choices(m.n, s, mut out) }
    fn step(m: Self, s: CommitState, a: CommitAct) -> Option<CommitState> { commit_step(m.n, s, a) }
    fn check(m: Self, s: CommitState, mut broken: Vec<verify.FailureId>) { commit_check(m.n, s, mut broken) }
}
let found = verify.spec<CommitModel, CommitState, CommitAct>(m).try_explore(.{ name: "commit" })
let assert .Proved { stats: .Graph { states, .. } } = found.verdict
```
`try_*` assert nothing by themselves: assert the verdict (docs/guide/testing.md:71-74). `Proof.Bounded`/`Sampled` are not proofs (pkg/verify/README.md "Core vocabulary").

Contracts `requires` / `ensures` are runtime checks that trap, not proofs (skills/blood/references/language.md:180-186).

## 3. Ownership, effects, concurrency

Ownership (docs/guide/ownership.md):
- Bare param = read borrow; `mut` = exclusive; `move` = takes ownership. Repeat `mut`/`move` at call sites (dot receivers automatic).
- No lifetime syntax; views (`view str`, `[T]`) cannot outlive the lender. Own with `.to_owned()` / `.to_vec()`; duplicate with `.clone()`.
- `@derive(Copy)` copies; `linear` consumed exactly once; everything else affine. No hidden refcounting.
- The checker is pre-alpha and still accepts some unsafe programs (.github/SECURITY.md "Known gaps").

Effects (docs/guide/effects.md):
- `fn f(x: T) -> U needs { S } fails { E }`, return type first (:5).
- `service` = interface, `layer` = implementation, `provide { L } { ... }` supplies it (:13-27). Roots are `main`, tests, and needs-free exports (docs/guide/ffi.md:24).

Concurrency (docs/guide/concurrency.md): `scope`/`fork`/`all`/`race` under `std.tasks.PoolTasks`. On wasm32 everything runs inline on one thread (`width() == 1`); a `Channel.recv` needing a later task never returns (:8). The engine needs none of this.

## 4. Modules, packages, caps, lockfile

- `namespace a.b` applies to the next `namespace` or EOF; public names resolve by full path, no imports (skills/blood/references/language.md:9-13). `priv` hides.
- `package.blood` (docs/guide/packages.md:8-24): `name`, `entry`, `src`, `deps`, `test_deps`, `grants`, `caps`, `test_caps`, `ffi`, `toolchain`, `version`.
- First-party package outside the Blood repo: `Dep { name: "csv", source: .Blood }`, fetched at the compiler's `vX.Y.Z` tag (docs/guide/packages.md:27); `blood pkg add csv`, `blood pkg add verify --test`.
- `package.lock` pins contents (docs/blood-defaults.md:119); `blood pkg lock|update|fetch`; `--frozen` = locked and offline.
- `caps: []` = no host access; omitted locally means **all** (docs/guide/packages.md:28). Set it explicitly.
- Std vs package: `std.json`, `std.time`, `std.url`, `std.compress`, `std.SecureMap` are std. `csv`, `verify`, `time` (named time zones, needs `.Fs`), `decimal`, `schedule`, `bsqlite` are packages (skills/blood/references/packages.md:28-32, 41, 71, 126, 134, 187, 207).
- `csv` and `verify` are `caps: []` (pkg/csv/package.blood, pkg/verify/package.blood).
- `@export` / `extern service` require `ffi: Ffi { symbols: [...] }`, trailing `*` allowed (docs/guide/ffi.md:3).
- `std.Map`/`Set` are unseeded (HashDoS); `std.SecureMap.new` needs `std.sys.Random` (std/map/secure.blood:121), which this target does not have; `SecureMap.with_key` takes a key instead (:128).

## 5. WebAssembly (most important)

### Exporting
`@export("symbol") pub fn name(...)` (docs/guide/ffi.md:22-26): non-generic, no `fails`, no `needs` except non-`@indirect` `extern service`s. Real example: bench/wasm/blood/bench.blood:253-254.

### Passing data (docs/guide/ffi.md:26, 60-62)
- `data: [u8]` or `mut out: [u8]` cross as two wasm params `(ptr, len)`. `len` counts elements (so `mut h: [u32]` is a word count).
- No slice/str returns. Either write into a caller buffer (`mut out`) and return the needed length, or return `Ptr<u8>` + `mut u32`, or pack into `u64`. Multi-value returns: not documented.
- `u64`/`i64` arrive in JS as BigInt (i64 results are signed: `BigInt.asUintN(64, v)`, bench/wasm/run.mjs:32-33); apply `>>> 0` to u32/pointers. `bool` is 0/1.
- `(NULL,0)` is an empty slice; `(NULL,n>0)` traps.

### Memory and allocator
- Exports: `memory`, `blood_alloc(len, align)` (0 = failure, contents not zeroed on reuse), `blood_free(ptr, len)`; call `__wasm_call_ctors()` once if present (docs/guide/ffi.md:61).
- Allocator: built-in zero-import boundary-tag segregated-fit allocator with coalescing (compiler/llvm/runtime/freestanding.blood:3-6).
- **Exports are demand-driven.** `blood_alloc`/`blood_free` appear only if an export allocates, uses an arena, or takes/returns something needing a host buffer such as a `mut` param (compiler/llvm/body/wasm.blood:45-65; test at compiler/llvm/llvm_wasm_rt_tests.blood:1270). `__blood_last_trap_ptr` appears only if something can trap.
- `memory.grow` detaches JS views: re-create `Uint8Array` after every call (pkg/ui/web/js/window.js:147-153, 275-276).
- Stack: 1 MiB default, `--stack-first` so overflow traps; `--wasm-stack-size` to change (compiler/drive_core/link_policy.blood:2198-2210, 2247-2266).
- SIMD128 on by default; `BLOOD_CPU=-mno-simd128` turns it off (docs/guide/ffi.md:57).

### Imports
None required: `new WebAssembly.Instance(module, {})` (bench/wasm/README.md:177-178; tools/ui-preview/replay.js:15 asserts `[]`). Host imports only if you declare `extern service` plus `ld_flags: ["--allow-undefined"]` (docs/guide/ffi.md:59).

### Traps
- Surface as `WebAssembly.RuntimeError`. Record at `__blood_last_trap_ptr()`: 16 bytes `{u32 kind, u32 expr_id, u32 fn_word, u32 fn_len}`, little-endian. When `fn_len > 0`, `fn_word` points to the function name; when `fn_len == 0` it is a numeric function ID (pkg/ui/web/js/trap.js:5-28; compiler/llvm/llvm_wasm_rt_tests.blood:1270-1310). Read the record from the trapped instance before discarding it (pkg/ui/web/js/window.js:50-58). Build with `--symbols` to keep names (release strips, compiler/drive_core/link_policy.blood:2260-2263).
- **After a trap the instance is retired**: exports, `blood_alloc`, `blood_free` all reject re-entry. Drop it and instantiate again; do not `blood_free` in `finally` (docs/guide/ffi.md:63; releases/v0.0.27.md:106).

### Global state
No mutable globals. Either stateless calls, or `std.hot` handle: `std.hot.box_new<State>(..) -> u64`, `try_box_take` / `box_put`, `try_box_drop` (docs/guide/ffi.md:29; std/hot.blood:183, 257, 273, 681; tools/ui-preview/frame.blood:10-39).

Reborrow rule: with `defer { std.hot.box_put<State>(handle, move s) }`, pass `mut out[0u64..len]` (where `let len = out.len()`), not `out`, to methods on the taken state, so the borrow ends before the deferred put (tools/ui-preview/frame.blood:41-49).

### What works on wasm32
| Feature | Evidence |
|---|---|
| `std.json.decode_bytes<T>` with `@derive(std.Json)` | exercised by the bench harness (recorded with 0.0.18; no CI job found): bench/wasm/blood/bench.blood:173-189 |
| `std.json.encode` | inferred only (pure Blood, std/json.blood:1159); no wasm test found |
| `std.Map`, `str`, `Vec` | exercised by the resolver regression probe (no CI job running it found): bench/wasm/resolver-probe/probe.blood, run.mjs |
| `csv`, `regex`, blake3, sha256 | exercised by the bench harness (0.0.18; no CI job found): bench/wasm/blood/bench.blood |
| f64 parse and format | inferred: std has its own Blood parser (std/parse/float.blood:33) and Ryu formatter (std/core.blood:50, std/text/f64.blood); `grep strtod\|snprintf std/` finds no use. The freestanding `strtod` is a stub returning 0.0 (compiler/llvm/runtime/freestanding.blood:690-694), so never call C `strtod`. No wasm f64 round-trip test found: write one first. |

### Build command
```sh
blood check
blood build engine --emit cdylib --target wasm32-unknown-unknown --opt z -o engine.wasm
```
- ENTRY may be a package name, namespace or function; a package or namespace exports all its `@export`s (compiler/drive/build/targets.blood:140-200). Prefer the package name (bench/wasm/resolver-probe/run.mjs does).
- `--emit cdylib` is what site/build.sh uses; bench uses the hidden alias `--cdylib` (bench/wasm/README.md:21-22).

### Minimal example (NOT COMPILED: assembled from repo patterns; compile it first as a smoke test)

`package.blood` (bench/wasm/blood/package.blood; docs/guide/packages.md:8-24):
```blood
Package {
    name: "engine"
    version: "0.1.0"
    src: "."
    caps: []
    test_caps: []
    ffi: Ffi { symbols: ["engine_*"] }
    toolchain: "0.0.28"
}
```
`engine.blood` (export shape: docs/guide/ffi.md:24; decode+catch: bench.blood:185-189; size-probing copy: pkg/ui/web/surface.blood:956-962 `copy_all`):
```blood
namespace engine

@derive(std.Json)
pub struct Req { reps: u64, sets: u64 }

@derive(std.Json)
pub struct Reply { ok: bool, total: u64 }

pub fn answer(input: [u8]) -> str {
    let parsed: Option<Req> = try { Option.Some { value: std.json.decode_bytes<Req>(input)? } } catch {
        std.json.Bad { .. } => Option.None,
    }
    match parsed {
        .Some { value: r } => if r.reps <= 100_000 && r.sets <= 1_000 {
            std.json.encode(Reply { ok: true, total: r.reps * r.sets })
        } else {
            std.json.encode(Reply { ok: false, total: 0 })
        },
        .None => std.json.encode(Reply { ok: false, total: 0 }),
    }
}

/// Always returns the needed length; copies only when it fits.
priv fn copy_out(src: [u8], mut out: [u8]) -> u32 {
    let n = src.len()
    if out.len() >= n && n > 0 {
        let _ = std.slice.copy_from<u8>(mut out, src)
    }
    n.to_u32()
}

@export("engine_call")
pub fn engine_call(input: [u8], mut out: [u8]) -> u32 {
    let reply = answer(input)
    copy_out(reply, mut out)
}
```
`engine_tests.blood` (docs/guide/testing.md:10):
```blood
namespace engine

test "multiplies" {
    assert answer("{\"reps\":5,\"sets\":3}") == "{\"ok\":true,\"total\":15}"
}
```
(Exact encoder field order/spacing is unverified.) The host pays for one extra recompute when the buffer is too small, which is fine for a pure function; do not use this retry shape on a mutating call.

`engine.mjs`, node or browser (alloc/call/view pattern: bench/wasm/resolver-probe/run.mjs; trap handling: pkg/ui/web/js/window.js:47-75, trap.js):
```js
function trapRecord(ex) {
  const p = (ex.__blood_last_trap_ptr?.() ?? 0) >>> 0
  if (!p) return null
  const [kind, expr, fnWord, fnLen] = new Uint32Array(ex.memory.buffer, p, 4)
  const fn = fnLen ? new TextDecoder().decode(new Uint8Array(ex.memory.buffer, fnWord, fnLen).slice()) : fnWord
  return { kind, expr, fn }
}

export async function createEngine(bytes) {
  const module = await WebAssembly.compile(bytes)
  let ex = null
  const boot = async () => {
    ex = (await WebAssembly.instantiate(module, {})).exports
    ex.__wasm_call_ctors?.()
  }
  await boot()
  const enc = new TextEncoder(), dec = new TextDecoder()
  const alloc = n => {
    const p = ex.blood_alloc(n, 16) >>> 0
    if (!p) throw Error('wasm alloc failed')
    return p
  }
  return async function call(obj) {
    const input = enc.encode(JSON.stringify(obj))
    try {
      const ip = alloc(input.length)
      new Uint8Array(ex.memory.buffer, ip, input.length).set(input)
      let cap = 4096
      for (;;) {
        const op = alloc(cap)
        const n = ex.engine_call(ip, input.length, op, cap) >>> 0
        if (n <= cap) {
          const text = dec.decode(new Uint8Array(ex.memory.buffer, op, n).slice())
          ex.blood_free(op, cap)
          ex.blood_free(ip, input.length)
          return JSON.parse(text)
        }
        ex.blood_free(op, cap)
        cap = n
      }
    } catch (err) {
      if (err instanceof WebAssembly.RuntimeError) err.blood = trapRecord(ex) // read before reboot
      await boot()   // a trapped instance cannot be reused
      throw err
    }
  }
}
```
Browser: `createEngine(await (await fetch('engine.wasm')).arrayBuffer())`. Node: `createEngine(await readFile('engine.wasm'))`.

### Module size (bench/wasm/README.md:131-145; measured with Blood 0.0.18, not 0.0.28)
Six kernels (csv, regex, json, blake3, sha256): speed 228,558 B raw / 70,195 gzip; `--opt z` 154,361 / 56,040; plus `wasm-opt -Oz` 140,377 / 52,093. A compiler test links a hand-written LLVM IR add function under 350 B (compiler/llvm/llvm_wasm_rt_tests.blood:1270); not a Blood export. `ui.web` preview size: not documented.

### How wasm is tested upstream
CI job `ui-preview` builds `tools/ui-preview` and runs `bun tools/ui-preview/replay.js` (.github/workflows/ci.yml:1525-1575); compiler tests link and run freestanding modules with node (compiler/llvm/llvm_wasm_rt_tests.blood). No Blood-level wasm test runner for user packages is documented; `@target(os: "wasm")` exists on tests (docs/guide/testing.md:12) but `blood test` has no `--target`. So: engine logic in `blood test`, wasm parity in node tests.

## 6. Date/time, JSON, CSV, SQLite without host services

- **Clock:** none on `wasm32-unknown-unknown`; the std doc says reading `std.sys.Clock.Live` fails to link (std/sys.blood:5-7). (The runtime also has a zero-returning `clock_gettime` stub, freestanding.blood:698; do not rely on either.) Pass `now_ms`, local date and UTC offset from JS, or provide a `Clock` layer over an imported function (std/sys.blood:6-7).
- **Pure `std.time` (no needs):** `date`, `days_from_civil`, `civil_from_days`, `add_days`, `weekday`, `parse_date`, `parse_rfc3339`, `format_date` (std/time.blood:61, 72, 121, 130, 136, 584, 602, 782). `wall_ns`, `local`, `sleep`, `Timer` need Clock (:204).
- **Named time zones:** `pkg/time` parse/query is pure, loading needs `.Fs` (pkg/time/package.blood). JS can do time zones instead.
- **JSON:** `std.json.decode`/`decode_bytes`/`encode` (std/json.blood:1159-1234), `std.json.Cursor` for hand-walking, fails `std.json.Bad`.
- **CSV:** `pkg/csv`, `caps: []`, exercised on wasm by the bench harness (pkg/csv/README.md; bench/wasm/blood/bench.blood).
- **SQLite:** `bsqlite` has caps `.Clock .Fs .Random .Stdio` (pkg/bsqlite/package.blood). The wasm route is `bsqlite.cabi`, which is workspace-only, and on freestanding wasm has no file access: snapshot interface only, not durable (pkg/bsqlite/README.md:80). Clock stays stopped and RNG unseeded unless the host sets them (:27, :47). Recommendation: do not use it; persist JSON in IndexedDB from JS.
- **Randomness:** no host entropy; pass seeds/IDs from JS.

## 7. UI: could `pkg/ui` + `ui.web` build the phone app?

**No, not without writing much of the host yourself.** What exists: `ui.web.Surface<Msg>` is zero-import; JS host renders quads/text with WebGPU or Canvas 2D, mirrors controls as invisible DOM buttons/inputs, has live regions and IME handling (pkg/ui/web/README.md; pkg/ui/web/js/host.js, editor.js).

Gaps:
1. **No video.** `v.surface` is documented as a "native subview placeholder" (pkg/ui/view.blood:3188-3191). `pkg/ui/web/js/window.js:179-194` decodes its rect, but `host.js` only hashes `frame.surfaces` (pkg/ui/web/js/host.js:291-300) and mounts no element. You would write the `<video>` overlay and your own loop on `openWindow`.
2. **No multiline text entry.** `pkg/ui/web/surface.blood:255-260, 327` excludes multiline fields from DOM controls; `pkg/ui/web/js/host.js:503` creates only `input` or `button`, never `textarea`.
3. **No input types / mobile keyboard hints.** No `inputmode`, `enterkeyhint` or `type=number` in host.js/editor.js; editor sets `autocomplete='off'`, `spellcheck=false` (pkg/ui/web/js/editor.js:39-40).
4. **Touch scrolling unverified and probably missing.** Web scroll comes from `wheel` (pkg/ui/web/js/host.js:1286-1308) and keys; pointer handlers send only down/move/up and call `preventDefault` (pkg/ui/web/js/host.js:1232-1285); the web event set has no pan/touch event (pkg/ui/web/js/abi.js:217-236; the host's `ev` map at pkg/ui/web/js/host.js:198 has none), while the core's direct-touch path uses `Input.Pan` (pkg/ui/step.blood:145, 3532). Not tested on a device.
5. **Images not drawn.** Image instances are copied out (window.js) but pkg/ui/web/js/render.js has no image drawing (only canvas-to-canvas `drawImage`, pkg/ui/web/js/render.js:950-964).
6. **Canvas-rendered text:** no native text selection, find-in-page, reflow or CSS theming; font metrics approximate (tools/ui-preview/README.md "What crosses the boundary"). Screen-reader support rests on an invisible DOM mirror; no mobile screen-reader testing documented.
7. **PWA pieces** (manifest, service worker, offline cache): not provided.
8. **Packaging:** the only web wrapper is `tools/ui-preview` (a preview tool whose build.sh copies libraries into a staging workspace). `ui` needs `allow_ffi` (pkg/ui/web/package.blood).

## 8. Gotchas

1. Integer `+ - *` trap on overflow in all builds; `/0` traps (docs/guide/traps.md:19). `v[i]` and bad `str` slicing trap. A trap kills the instance, so validate input and return errors as data.
2. Integer `to_*()` conversions wrap silently; float-to-int saturates, NaN gives 0 (docs/guide/traps.md:20).
3. `requires`/`ensures` trap at runtime (skills/blood/references/language.md:180-186).
4. No guaranteed tail calls; use `loop`/`continue` (skills/blood/references/traps.md:94).
5. `Map`/`Set` are unseeded. `get_view` borrows; `get` and `lookup` clone (`get` fails, `lookup` returns Option) (skills/blood/references/traps.md:104, 115-129).
6. No `Vec.first/last/iter`, `Map.iter` (skills/blood/references/traps.md:261).
7. `dbg` is silent on wasm (skills/blood/references/language.md:93).
8. No formatter.
9. `callee_facts` errors cascade; fix the first one (skills/blood/SKILL.md:130).
10. `blood test` only checks reached code (may skip an untested `main()`); always finish with `blood check` + `blood lint` (skills/blood/SKILL.md:11-12).
11. Release notes show frequent breaking changes between 0.0.x releases (releases/v0.0.27.md:90+, v0.0.28.md "Upgrading"). Pin `toolchain:` and commit `package.lock`.
12. No package registry; model-written Blood will lean on other languages' habits. Check signatures with `blood map --sig` and `blood guide`.
13. Ownership checker still accepts some unsafe programs (.github/SECURITY.md).
14. `.blood/` store: never trust one from a cloned repo; keep it out of git (.github/SECURITY.md).

Not documented / not found: multi-value wasm returns; minimum browser versions; a wasm test runner for user packages; `ui.web` on real phones; wasm f64 round-trip tests.
