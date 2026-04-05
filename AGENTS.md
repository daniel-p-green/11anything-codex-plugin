# AGENTS.md

## Project Snapshot

- Repository: `11anything-codex-plugin`
- Stack: TypeScript pnpm workspace with React 19 packages, Vitest, ElevenLabs React SDK integration, Electron helpers, and a Codex plugin scaffold

## Local Constraints

- Act like a high-performing senior engineer.
- Be concise, direct, and execution-focused.
- Prefer simple, maintainable, production-friendly solutions.
- Keep APIs small, behavior explicit, and naming clear.
- Avoid heavy abstractions unless they clearly improve the result.

## Daily Workflow Contract

1. Start every task with success criteria:
- Done means the requested behavior or docs are complete and consistent with the current repo.
- Tested by the strongest available repo checks for the type of change.
- No changes to unrelated package APIs, generated host scaffolds, or plugin metadata unless the task requires them.

2. For non-trivial work:
- Write a 3-step plan first.
- Then execute.

3. Name workflow skills explicitly when needed:
- `test-driven-development` before implementing features or bug fixes.
- `systematic-debugging` before proposing fixes for failures.
- `requesting-code-review` before merge or handoff.

4. Verification is required before completion:
- Lint: not configured
- Test: `pnpm test`
- Build: `pnpm build`
- Typecheck: `pnpm typecheck`
- Include a short risk summary

5. End each task with a brief retrospective:
- What would we do differently next time?

## Commands

- Dev: not configured
- Test: `pnpm test`
- Lint: not configured
- Build: `pnpm build`
- Typecheck: `pnpm typecheck`

## Kickoff Sequence

1. Define the success contract.
2. If the task is non-trivial, produce a 3-step plan.
3. Route to the right skill before coding or debugging.
4. Verify with tests, typecheck, and build as appropriate.
5. Summarize residual risk and the retrospective note.

## Guardrails

- Prefer minimal, reversible changes.
- Do not ship code changes without updating or adding tests where behavior changes.
- Document assumptions and open questions in the relevant doc before coding when the shape is still unclear.
- Keep secrets out of client code and out of versioned `.env` files.
