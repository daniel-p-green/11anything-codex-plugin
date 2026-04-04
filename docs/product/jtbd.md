# JTBD: 11anything

Date: 2026-04-03
Repository: descript-codex-plugin

## Core Job Statement

When I am adding voice control to an existing React or Electron app, I want a small runtime plus setup automation, so I can ship a working voice command surface without designing the whole integration stack myself.

## Primary Jobs

1. Add a voice command palette that can execute known app actions quickly.
2. Add a conversation widget that can handle fuzzy voice or text requests through ElevenLabs when no deterministic local action exists.

## Job Steps

| Step | Current friction | Desired progress |
|---|---|---|
| Discover | Teams do not know which pieces belong in the runtime versus host app | Clear package boundaries and scaffold docs |
| Decide | Hard to choose between local actions and full agent routing | Hybrid model with explicit fallback |
| Execute | Wiring env, providers, shortcuts, and host files is repetitive | Scaffold writes the default integration path |
| Verify | Runtime and scaffold regressions are easy to miss | focused unit, React, and fixture tests |
| Maintain | Host apps drift from the original integration | small APIs and replaceable generated files |

## Outcome Expectations

- Speed: reach a host-app demo in one integration pass.
- Confidence: know which files and APIs to customize after scaffolding.
- Control: keep deterministic local actions in the app’s control while allowing agent fallback where useful.

## Forces of Adoption

### Push (pain)

- Voice integrations usually require custom setup in every app.
- Teams do not want to expose secrets in frontend code or invent runtime patterns ad hoc.

### Pull (benefits)

- One runtime model across supported app types.
- Faster app integration through the Codex plugin scaffold.

### Anxiety (risk)

- SDK drift, host app variance, and concern that generated code may be hard to unwind.

### Habits (status quo)

- Keep voice features as one-off prototypes or avoid them entirely due to integration cost.

## Evidence Links

- User quote / ticket: not available yet; this doc is inferred from the current project direction.
- Interview / note: derived from the implemented package and scaffold structure in this repository.

