# Test Strategy: 11anything

Date: 2026-04-03
Repository: 11anything-codex-plugin
Working stack: TypeScript monorepo, pnpm workspace, React 19, Vitest, ElevenLabs React SDK, Electron helpers, Codex plugin scaffolding

## Quality Gates

- Lint: not configured
- Test: `pnpm test`
- Build: `pnpm build`
- Typecheck: `pnpm typecheck`

## Test Scope

### Unit

- Core business logic: action matching, local execution, confirmation gating, and agent delegation in `packages/core/src/core.test.ts`
- Validation rules: host detection and dependency insertion in scaffold fixtures
- Error handling: unsupported host errors, microphone fallback behavior, and missing local action handling

### Integration

- Data boundaries: React provider state sync with the ElevenLabs hook surface
- Service boundaries: adapter-created client tools invoking registered local actions
- State transitions: palette open/close, message rendering, text fallback, pending confirmation, and scaffold writes to temp host projects

### End-to-End

- Primary user flow: not yet covered with a real app fixture or browser automation
- Critical edge flow: not yet covered for a real ElevenLabs session or a live Electron host

## Requirement-to-Test Mapping

| PRD criterion | Test level | Test case id |
|---|---|---|
| local matched command executes | Unit | `core.executeIntent.local-action` |
| destructive action requires confirmation | Unit | `core.executeAction.pending-confirmation` |
| microphone denial triggers fallback | Integration | `react.permission-denied.text-fallback` |
| supported host gets scaffolded correctly | Integration | `scaffold.next`, `scaffold.vite`, `scaffold.electron` |

## Test Data and Fixtures

- Required fixtures: temporary host app directories with minimal `package.json` and entry files
- Synthetic data needs: mock action definitions, mock transcript messages, mocked ElevenLabs hook callbacks
- Cleanup strategy: use temp directories per test run and allow the OS temp cleanup lifecycle

## Release Verification Checklist

- [x] All new/changed behavior covered by tests
- [x] Regression tests pass
- [x] No flaky tests introduced in the current local suite
- [x] Risk summary written in project documentation
