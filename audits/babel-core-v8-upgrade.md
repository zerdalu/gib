# `@babel/core` v8 Upgrade & Babel Removal Audit

- **Initial Audit Date:** 2026-12-08
- **Last Re-audited:** 2026-12-24
- **Target packages:** `@babel/core` (`^7.29.17` -> `8.1.9`) / `oxc-transform-react` (`0.164.0`) + `@vitejs/plugin-react` (`^6.3.1` -> `6.4.0`)
- **Decision:** **Hold — Do not upgrade to `@babel/core@8.x`; defer Babel removal (`oxc-transform-react`) until upstream experimental warnings and key `0.x` regressions clear**

---

## Executive Summary

1. **Babel 8 upgrade remains blocked (unchanged since 2026-12-08):** While `@rolldown/plugin-babel@0.3.2` accepts `@babel/core` v8 in its `peerDependencies` and the local runtime satisfies `@babel/core@8.x`'s engine requirement (`^22.18.0 || >=24.11.0`), `babel-plugin-react-compiler@1.0.0` has not shipped a Babel 8 fix ([`react/react#36868`](https://github.com/react/react/issues/36868) remains open). Upgrading `@babel/core` to v8 breaks compilation on components with destructured default props, and because `babel-plugin-react-compiler` catches `CompileError` without failing the build, affected components **silently lose React Compiler memoization**.
2. **Oxc React Compiler (`oxc-transform-react`) is now the official Rust path, with parity verified on `gib`, but still carries `0.x` / experimental caveats:** The Rust/Oxc port moved under the React GitHub organization at [`react/compiler`](https://github.com/react/compiler) on 2026-12-19, [`oxc.rs`](https://oxc.rs/docs/guide/usage/transformer/react-compiler) marks it production-ready, and `@vitejs/plugin-react@6.4.0` supports `oxc-transform-react@0.164.0`. An isolated parity check on `gib` compiled all 69/69 components and hooks with zero diagnostics. However, both `napi/transform-react/README.md` and `@vitejs/plugin-react@6.4.0` still mark native React Compiler support as experimental, `oxc-transform-react` has tight peer-range coupling and active `0.x` edge-case bugs (including runtime regression `react/compiler#43`, sourcemap gap `#38`, and expression comment stripping `#35`). For a reusable project template, hold on removing Babel until those stabilize.

---

## Dependency & Toolchain Inventory (as of 2026-12-24)

| Package                       | Current Version   | Latest / Peer Range                                        | Notes                                                                                                              |
| :---------------------------- | :---------------- | :--------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `@babel/core`                 | `7.29.17`         | `8.1.9` (`7.29.21` on v7)                                  | Direct `devDependency` in `package.json`; ships built-in `./lib/index.d.ts` in v8                                  |
| `@rolldown/plugin-babel`      | `0.3.2`           | `@babel/core`: `^7.29.0 \|\| ^8.0.0-rc.1`                  | Used in `vite.config.ts` with `reactCompilerPreset()`                                                              |
| `@vitejs/plugin-react`        | `6.3.1`           | `6.4.0` (`oxc-transform-react`: `>=0.152.0 <0.165.0`)      | `6.4.0` widened `oxc-transform-react` peer range (was `<0.157.0` in `6.3.1`); native `compiler` still experimental |
| `babel-plugin-react-compiler` | `1.0.0`           | `1.0.0` (last published 2026-05-08); no `@babel/core` peer | Still incompatible with Babel 8 (`react/react#36868` open); `pnpm` will not block v8 installation                  |
| `@types/babel__core`          | `7.20.5`          | Babel 7 only                                               | Redundant/conflicting under `@babel/core@8.x`                                                                      |
| `oxc-transform-react`         | _(not installed)_ | `0.164.0` (published 2026-12-21)                           | Published from [`react/compiler`](https://github.com/react/compiler); optional peer of `@vitejs/plugin-react`      |

> **Note on `@babel/runtime`:** Removing the Babel compiler toolchain eliminates 4 direct `devDependencies` (`@babel/core`, `@rolldown/plugin-babel`, `@types/babel__core`, `babel-plugin-react-compiler`) and 15 transitive `@babel/*` / `@types/babel__*` compiler packages. `@babel/runtime@8.1.5` remains only as a small transitive runtime helper of `@base-ui/react@1.9.0`.

---

## Root Cause of Babel 8 Incompatibility

1. **Babel 8 AST helper breaking change ([`react/react#36868`](https://github.com/react/react/issues/36868)):**
   - In `@babel/core` / `@babel/types` v8, `t.isLVal()` returns `false` for `AssignmentPattern` (destructured parameters with default values) and `RestElement` (requiring `t.isPatternLike()` instead).
   - Confirmed still open and reproducing as of 2026-12-12.
2. **`babel-plugin-react-compiler@1.0.0` relies on `isLVal()`:**
   - Inspected `node_modules/babel-plugin-react-compiler/dist/index.js`: `BuildHIR::lowerAssignment` and `FindContextIdentifiers` still assert `isLVal()` on object property values, throwing:
     - `Todo: (BuildHIR::lowerAssignment) Expected object property value to be an LVal, got: AssignmentPattern`
     - `[FindContextIdentifiers] Expected object property value to be an LVal, got: ...`
3. **Silent degradation in Vite:**
   - `vite.config.ts` configures `babel({ presets: [reactCompilerPreset()] })`.
   - Under Babel 8, `babel-plugin-react-compiler` catches these `CompileError`s and skips optimizing the affected component without failing `cf build` / `vite build`.

---

## Affected Components in `gib`

Components using destructured props with default values (non-exhaustive examples in `ui/components/`):

- `ui/components/separator.tsx` (`Separator` — `orientation = "horizontal"`)
- `ui/components/badge.tsx` (`Badge` — `variant = BadgeVariants.Default`)
- `ui/components/toast.tsx` (`ToastProvider` — `timeout = 4000, limit = 4`)
- `ui/components/slider.tsx` (`Slider` — `showValue = false`)
- `ui/components/input.tsx` (`Input` — `size = InputSizes.Md`)
- `ui/components/menu.tsx` (`MenuItem` — `danger = false`)
- `ui/components/tooltip.tsx` (`TooltipProvider` — `delay = 400`)

---

## Oxc React Compiler (`oxc-transform-react`) Evaluation (2026-12-24)

### Parity Check on `gib`

Tested `oxc-transform-react@0.164.0` against `babel-plugin-react-compiler@1.0.0` across all 28 files in `src/` and `ui/` (plus the `reactCompiler: false` server pass on `worker/index.ts` and `shared/types/api-response.ts`):

- **69 / 69** components and hooks compiled by both Babel and Oxc (including all destructured-default components above).
- **0 fatal errors** and **0 recoverable diagnostics** (`reportDiagnostics: true`).
- **27 / 28 files** produced identical `_c(N)` cache slot counts.
- **1 difference:** `ui/components/slider.tsx` dropped from `_c(20)` (Babel `1.0.0`) to `_c(18)` (Oxc `0.164.0`) because Oxc pruned 2 unused cache slots that Babel spent memoizing the inline callback passed directly into an unmemoized `Array.from(...)` call.

### Template-Level Caveats Keeping Us on Hold for Now

Even though `gib`'s current 28 files compile cleanly, `gib` is a reusable application template where cloned projects will grow arbitrarily:

- **Experimental status still present upstream:** While [`oxc.rs`](https://oxc.rs/docs/guide/usage/transformer/react-compiler) marks Oxc's React Compiler production-ready, both `react/compiler`'s `napi/transform-react/README.md` and `@vitejs/plugin-react@6.4.0`'s README still flag native React Compiler support as experimental.
- **Active `0.x` codegen/tooling bugs:**
  - [`react/compiler#43`](https://github.com/react/compiler/issues/43): regression (since `0.156.0`, still open in `0.164.0`) where `() => items?.[0].run()` passed to a custom hook reads `.run` eagerly during render as a cache key, risking runtime `TypeError`s.
  - [`react/compiler#38`](https://github.com/react/compiler/issues/38): generated `const $ = _c(N)` has no source mapping, preventing React component stack frame symbolication in error trackers.
  - [`react/compiler#35`](https://github.com/react/compiler/issues/35): comments inside expressions (such as `/* @vite-ignore */` in dynamic imports) are dropped in files with compiled components.
  - [`vitejs/vite-plugin-react#1635`](https://github.com/vitejs/vite-plugin-react/issues/1635) (fix open in [`#1638`](https://github.com/vitejs/vite-plugin-react/pull/1638)): `vite:react-compiler` invokes `oxc-transform-react` even on non-JSX server/Worker modules (`worker/*.ts`).
- **Tight peer dependency ceiling:** `@vitejs/plugin-react@6.4.0` requires `oxc-transform-react: >=0.152.0 <0.165.0`, forcing lockstep upgrades whenever `oxc-transform-react` cuts a minor release.

---

## Recommendations

### 1. Stay on `@babel/core@^7.29.17` (Recommended Now)

- Keep `"@babel/core": "^7.29.17"` (or patch-update within `7.x`, latest `7.29.21`) in `package.json`.
- Keep `@types/babel__core` while remaining on Babel 7 so `@rolldown/plugin-babel` type definitions resolve cleanly.
- Prefer the Oxc migration path (Section 3) over upgrading to Babel 8, since upstream React Compiler development has shifted to [`react/compiler`](https://github.com/react/compiler) while `babel-plugin-react-compiler@1.0.0` remains untouched.

### 2. Signals to Watch Before Removing Babel (Oxc Migration Trigger)

Revisit and migrate off Babel once these signals turn green:

1. **`@vitejs/plugin-react` drops the experimental banner & stabilizes its peer range** ([`vitejs/vite-plugin-react` releases / CHANGELOG](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/CHANGELOG.md)) and merges [`#1638`](https://github.com/vitejs/vite-plugin-react/pull/1638) (skip idle non-JSX server transforms).
2. **`react/compiler` removes the experimental warning from `napi/transform-react/README.md`** (or cuts a stable `1.0` / officially recommended release on [`github.com/react/compiler`](https://github.com/react/compiler)).
3. **Key correctness & observability issues close:** specifically [`react/compiler#43`](https://github.com/react/compiler/issues/43) (optional-chain cache key runtime regression), [`react/compiler#38`](https://github.com/react/compiler/issues/38) (component stack frame sourcemaps), and [`react/compiler#35`](https://github.com/react/compiler/issues/35) (preserving expression magic comments).

### 3. Babel Removal & Oxc Migration Checklist

When ready to switch to `oxc-transform-react`:

1. Remove `@babel/core`, `@rolldown/plugin-babel`, `@types/babel__core`, and `babel-plugin-react-compiler` from `package.json`.
2. Upgrade `@vitejs/plugin-react` to the latest release and install a compatible `oxc-transform-react` as a `devDependency`.
3. Update `vite.config.ts`: remove `@rolldown/plugin-babel` and `reactCompilerPreset`, and switch `react()` to `react({ compiler: true })` (optionally setting `exclude: [/\/node_modules\//, /\/worker\//]` if `#1638` is not yet shipped).
4. Temporarily run a build with `react({ compiler: { reportDiagnostics: true } })` to confirm zero fatal or recoverable diagnostics.
5. Update Babel references in `README.md`, `docs/SECRETS.md`, `ai/prompt.md`, and mark this audit superseded.
6. Run `pnpm run build`, `pnpm run lint`, `pnpm run fmt:check`, and `pnpm test`.

### 4. Fallback: Future `@babel/core@8.x` Upgrade Checklist (Only If Staying on Babel)

If `babel-plugin-react-compiler` fixes [`react/react#36868`](https://github.com/react/react/issues/36868) before Oxc stabilizes:

1. Upgrade `@babel/core` to `^8.x` and `babel-plugin-react-compiler` to the compatible release.
2. Remove `@types/babel__core` from `package.json`, since `@babel/core@8` bundles its own TypeScript declarations (`./lib/index.d.ts`).
3. Temporarily verify React Compiler diagnostics (`logger.logEvent` for `CompileError`) during a build to confirm zero silent bailouts.
4. Run `pnpm run build`, `pnpm run lint`, `pnpm run fmt:check`, and `pnpm test`.
