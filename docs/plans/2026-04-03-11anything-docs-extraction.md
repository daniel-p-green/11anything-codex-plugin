# 11anything Documentation Extraction Implementation Plan

Date: 2026-04-03
Repository: descript-codex-plugin
Feature slug: 11anything-docs-extraction

> Required workflow:
> 1) Define success criteria
> 2) If non-trivial, write a 3-step plan before code
> 3) Implement with test-first discipline

## Goal

Capture the current `11anything` product, engineering, and workflow context in human-editable docs so another engineer or AI agent can understand the project without reverse-engineering the codebase first.

## Inputs

- `README.md`
- `packages/core/src/*`
- `packages/react/src/*`
- `packages/electron/src/*`
- `plugins/11anything/.codex-plugin/plugin.json`
- `plugins/11anything/scripts/scaffold-11anything.mjs`
- existing tests under `packages/*` and `plugins/11anything/scripts`

## Execution Plan (3 Steps)

1. Extract current product intent, supported hosts, and package boundaries from the repo.
2. Translate the codebase into discovery, product, and engineering docs with explicit non-goals and assumptions.
3. Add an `AGENTS.md` workflow contract so future work uses consistent planning, verification, and risk reporting.

## Task Breakdown

### Task 1

- Files to modify: `docs/discovery/idea-brief.md`, `docs/product/prd.md`, `docs/product/jtbd.md`, `docs/product/use-cases.md`
- Tests to add first: not applicable for prose-only extraction
- Definition of done: docs reflect the current project behavior and supported scope

### Task 2

- Files to modify: `docs/engineering/test-strategy.md`, `docs/plans/2026-04-03-11anything-docs-extraction.md`
- Tests to add first: not applicable for prose-only extraction
- Definition of done: quality gates and real test coverage are documented accurately

### Task 3

- Files to modify: `AGENTS.md`
- Tests to add first: not applicable for prose-only extraction
- Definition of done: the repo has an explicit workflow contract with commands, guardrails, and retrospective expectations

## Verification Commands

- Dev: not configured
- Test: `pnpm test`
- Lint: not configured
- Build: `pnpm build`
- Typecheck: `pnpm typecheck`

## Risk Notes

- The docs are inferred from the current implementation and may drift if the runtime or scaffold changes without doc updates.
- No live ElevenLabs integration test exists yet, so production-session behavior is still partly specification-by-code.

## Retrospective Prompt

What would we do differently next time to reduce risk or increase delivery speed?

