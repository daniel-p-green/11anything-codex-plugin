# 11anything Hardening Plan (Red-Green TDD)

## Summary

Harden `11anything` from a green-in-repo prototype into a consumer-safe package-first installer by fixing the five review findings and directly addressing the integration-risk summary.

Chosen defaults:
- Scaffold strategy: keep string-based rewrites, but make them fail fast with explicit diagnostics instead of silently succeeding.
- Verification strategy: staged hardening that ends with minimal Next/Vite/Electron consumer fixtures in the same effort.
- Script strategy: migrate plugin scripts from `.mjs` to TypeScript and bring them under normal workspace typecheck.

No production code is written before a failing test exists for each behavior change. Each task follows strict red-green-refactor and lands in small commits.

## Key Changes

### 1. Harden package boundaries and published artifacts
- Update all package manifests so `types` and `exports.types` point at built declaration output in `dist`, not `src`.
- Keep `src` out of the public contract except where explicitly intended for assets like `styles.css`.
- Add packaging verification that asserts each built package resolves through its published entrypoints after `pnpm build`.

Public interface changes:
- Package metadata only:
  - `@11anything/core`, `@11anything/react`, `@11anything/electron` will publish `types` from `dist/index.d.ts`.
- No runtime API shape changes in `core`, `react`, or `electron`.

### 2. Make scaffold rewrites explicit and trustworthy
- Refactor scaffold mutations into typed helpers that return structured outcomes: `applied`, `already-present`, or `insertion-point-missing`.
- Keep current text-rewrite approach for `Next layout`, `Vite main root`, and `Electron preload/main`, but require each rewrite to detect success by exact postcondition checks.
- Fail the command with actionable errors when the expected host shape is unsupported instead of returning success after a no-op.
- Improve CLI output so it reports which host file was updated, skipped as already installed, or blocked.

Public interface changes:
- CLI behavior changes:
  - `scaffold-11anything` exits non-zero when it cannot safely inject required wiring.
  - stdout/stderr becomes more explicit about what was changed and why a host was rejected.
- No new CLI flags in this pass.

### 3. Remove host-path assumptions from ElevenLabs UI starter generation
- Replace the fixed `../../components/ui` import base with host-aware detection plus explicit fallback rules.
- For supported hosts, derive starter import roots from actual app structure before writing files.
- If the expected component location cannot be detected, fail with a targeted setup message instead of generating uncompilable starters.
- Keep server-backed route generation for Next.js, but validate the chosen starter layout and import base together.

Public interface changes:
- Generated starter files may use different import paths than today, based on detected host layout.
- Component install flow may now stop with a clear error when import resolution is impossible.

### 4. Bring plugin scripts under modern static guarantees
- Convert scaffold and ElevenLabs UI integration scripts to TypeScript and include them in workspace typecheck.
- Replace loose `any` in generated-template builders and planning helpers with narrow internal types.
- Keep runtime behavior stable while moving parsing, rewrite, and generation code behind small typed functions.
- Preserve the current Node CLI entrypoint behavior, but compile scripts as part of normal workspace build/test confidence.

Public interface changes:
- Internal implementation only.
- If needed, add a thin JS launcher that forwards to built TS output, but keep the user-facing command unchanged.

### 5. Add external-consumer verification and clean repo-facing docs
- Add minimal host fixtures for Next App Router, Vite React, and Electron React that are purpose-built for scaffold verification.
- Add tests that scaffold into each fixture, then run host-specific verification commands against the generated result.
- Keep current unit tests, but add contract-style tests around generated app output and failure cases.
- Replace machine-local absolute links in `README.md` with relative repo links and refresh docs to match new fail-fast behavior.

Public interface changes:
- Documentation only.
- No product API change, but docs will explicitly state supported host shapes and failure behavior.

## TDD Execution Plan

### Task Group 1: Package metadata hardening
1. Red: add failing tests that inspect each package manifest and assert `types` and `exports.types` target `dist`.
2. Red check: run only those manifest tests and confirm they fail on current `src/index.ts` metadata.
3. Green: update package manifests to built declaration paths.
4. Green check: run targeted tests, then `pnpm build`, and verify built declarations exist where manifests point.
5. Refactor: extract shared manifest assertions if duplication appears.

### Task Group 2: Fail-fast scaffold rewrite engine
1. Red: add failing tests for Next/Vite/Electron scaffold flows where the expected insertion token is absent or structurally different; assert the command throws a precise error instead of silently succeeding.
2. Red check: run those specific scaffold tests and confirm current behavior fails for the wrong reason or passes incorrectly.
3. Green: implement typed rewrite helpers with explicit success detection and fail-fast error paths.
4. Green check: rerun targeted scaffold tests, then full script tests.
5. Refactor: consolidate repeated rewrite-result handling and CLI note formatting.

### Task Group 3: Host-aware starter import resolution
1. Red: add failing tests for `components add` against hosts with different component directory layouts, plus tests for unsupported layouts that must hard-fail.
2. Red check: confirm current generator emits the wrong fixed path.
3. Green: implement import-base detection and validation before writing starter files.
4. Green check: rerun targeted generator tests and verify written starter content matches the detected host layout.
5. Refactor: centralize host layout discovery and starter-path planning.

### Task Group 4: TypeScript migration for plugin scripts
1. Red: add a failing workspace typecheck expectation by moving one script at a time into TS coverage and capturing the current type errors.
2. Red check: run focused typecheck for the migrated script and confirm failure is real.
3. Green: migrate scripts to TypeScript, add narrow types for rewrite planning and integration generation, and keep the CLI contract stable.
4. Green check: run `pnpm typecheck` and targeted script tests after each migrated script lands.
5. Refactor: remove temporary compatibility code and unify shared script types.

### Task Group 5: Consumer fixture verification
1. Red: add failing fixture tests that scaffold into minimal Next/Vite/Electron apps and then run host-specific verification commands; start with one host, then expand.
2. Red check: confirm at least one fixture currently exposes the brittle behavior from the review.
3. Green: land the minimum product fixes needed so each fixture passes scaffold plus host-specific verification.
4. Green check: run the full fixture matrix locally after each host is added.
5. Refactor: keep fixture templates minimal and reuse helper utilities for temp workspace setup.

### Task Group 6: Docs and guardrails
1. Red: add a failing docs/link validation test or snapshot check that rejects absolute machine-local links in `README.md`.
2. Green: rewrite README links and update usage notes to reflect fail-fast scaffold behavior, supported host shapes, and fixture-backed confidence.
3. Green check: rerun docs validation plus full repo checks.
4. Refactor: tighten wording so docs describe supported cases only.

## Test Plan

Required repo checks after each task group where relevant:
- `pnpm test`
- `pnpm typecheck`
- `pnpm build`

New test scenarios:
- Package manifests resolve `types` to built declarations only.
- Next scaffold throws when `app/layout.tsx` lacks a safe insertion point.
- Vite scaffold throws when `src/main.tsx` cannot be safely wrapped.
- Electron scaffold throws when preload/main shapes cannot be safely updated.
- Repeat scaffold on an already-installed host is idempotent and reports `already-present`.
- `components add` detects valid component import roots for supported host layouts.
- `components add` fails clearly when no supported component root is found.
- Next server-backed starters still generate the expected API routes.
- Fixture apps pass scaffold plus host-specific verification after generation.
- README contains only repo-portable links.

Acceptance criteria:
- All five reviewed issues are closed by tests.
- The risk summary is addressed by fixture-backed integration verification, typed scripts, and explicit failure behavior.
- No public runtime APIs regress in `core`, `react`, or `electron`.

## Assumptions

- Scope is limited to the issues identified in the review plus the integration-risk hardening needed to make them durable.
- We are not introducing AST-based rewrites in this pass because the chosen direction is fail-fast regex/text rewrites with strict postcondition checks.
- The component installer remains limited to the currently supported host families: Next App Router, Vite React, and Electron React.
- If TypeScript migration requires a tiny Node launcher shim for CLI compatibility, that shim is acceptable so long as the user-facing command stays the same.
- The first implementation task should save this plan into `docs/plans/2026-04-04-11anything-hardening-plan.md` before execution begins.
