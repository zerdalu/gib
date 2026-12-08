# `@babel/core` v8 Upgrade Audit

- **Date:** 2026-12-08
- **Target package:** `@babel/core` (`^7.29.17` -> `8.1.5`)
- **Decision:** **Hold — Do not upgrade to `@babel/core@8.1.5` yet**

---

## Executive Summary

While `@rolldown/plugin-babel@0.3.2` accepts `@babel/core` v8 in its `peerDependencies` and the local runtime (`Node v26.13.1`) satisfies `@babel/core@8.1.5`'s engine requirement (`^22.18.0 || >=24.11.0`), upgrading to `@babel/core@8.1.5` breaks **`babel-plugin-react-compiler@1.0.0`** on components that use destructured props with default values. Because `@rolldown/plugin-babel` catches `CompileError` inside React Compiler without failing the build, affected components would **silently lose React Compiler memoization**.

---

## Dependency & Toolchain Inventory

| Package                       | Current Version | Target / Peer Range                                    | Notes                                                                             |
| :---------------------------- | :-------------- | :----------------------------------------------------- | :-------------------------------------------------------------------------------- |
| `@babel/core`                 | `7.29.17`       | `8.1.5`                                                | Direct `devDependency` in `package.json`; ships built-in `./lib/index.d.ts` in v8 |
| `@rolldown/plugin-babel`      | `0.3.2`         | `@babel/core`: `^7.29.0 \|\| ^8.0.0-rc.1`              | Used in `vite.config.ts` with `reactCompilerPreset()`                             |
| `@vitejs/plugin-react`        | `6.3.1`         | `oxc-transform-react`: `>=0.152.0 <0.157.0`            | Provides `reactCompilerPreset()` (Babel path) and optional `compiler` (Oxc path)  |
| `babel-plugin-react-compiler` | `1.0.0`         | `@babel/types`: `^7.26.0` (dep), no `peerDependencies` | No `@babel/core` peer constraint, so `pnpm` will not block v8 installation        |
| `@types/babel__core`          | `7.20.5`        | Babel 7 only                                           | Redundant/conflicting under `@babel/core@8.x`                                     |

---

## Root Cause of Incompatibility

1. **Babel 8 AST helper breaking change (`facebook/react#36868`):**
   - In `@babel/core` / `@babel/types` v8, `t.isLVal()` returns `false` for `AssignmentPattern` (destructured parameters with default values) and `RestElement` (requiring `t.isPatternLike()` instead).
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

## Recommendations

### 1. Stay on `@babel/core@^7.29.17` (Recommended Now)

- Keep `"@babel/core": "^7.29.17"` in `package.json` until `babel-plugin-react-compiler` ships a release compatible with Babel 8 AST helpers (`t.isPatternLike`).
- Keep `@types/babel__core` while remaining on Babel 7 so `@rolldown/plugin-babel` type definitions resolve cleanly.

### 2. Future `@babel/core@8.x` Upgrade Checklist

When `babel-plugin-react-compiler` adds Babel 8 support:

1. Upgrade `@babel/core` to `^8.x` and `babel-plugin-react-compiler` to the compatible release.
2. Remove `@types/babel__core` from `package.json`, since `@babel/core@8` bundles its own TypeScript declarations (`./lib/index.d.ts`).
3. Temporarily verify React Compiler diagnostics (`logger.logEvent` for `CompileError`) during a build to confirm zero silent bailouts.
4. Run `pnpm run build`, `pnpm run lint`, `pnpm run fmt:check`, and `pnpm test`.

### 3. Alternative: Migrate Off Babel to `oxc-transform-react`

- `@vitejs/plugin-react@6.3.1` supports `react({ compiler: true })` using `oxc-transform-react` (`>=0.152.0 <0.157.0`), which eliminates `@babel/core`, `@rolldown/plugin-babel`, `@types/babel__core`, and `babel-plugin-react-compiler`.
- Only pursue this route after verifying parity with the current `reactCompilerPreset()` output.
