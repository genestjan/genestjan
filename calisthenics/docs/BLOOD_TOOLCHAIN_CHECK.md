# Blood toolchain check (2026-12-30)

| Item | Value |
|---|---|
| Release | 0.0.28, `blood 0.0.28 (#de7e0ab5, store vintage #b6a0044a)` |
| Archive SHA-256 | `6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b` |
| Source reviewed | `anomalyco/blood` at `520e7e4f7fc1d6682c532f8a6bb3399dbdeed0a1` |
| Licence | MIT |
| Machine | Ubuntu 24.04, 4 CPUs, 15 GB RAM, Clang 18.1.3, wasm-ld 18, Node 22.24.0 |

Install (the script was read in full first; `blood-lang.org` is blocked in the cloud environment,
so the copy in the official repository is used):

```sh
git clone --depth 1 https://github.com/anomalyco/blood
sh blood/tools/install/install.sh --version 0.0.28
export PATH="$HOME/.blood/bin:$PATH"
```

WebAssembly build that was run and verified:

```sh
blood build <namespace>.root --target wasm32-unknown-unknown --emit cdylib -o app.wasm
```
