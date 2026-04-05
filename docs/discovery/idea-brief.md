# Idea Brief: 11anything

Date: 2026-04-03
Repository: 11anything-codex-plugin
Working stack: TypeScript monorepo, pnpm workspace, React 19, Vitest, ElevenLabs React SDK, Electron helpers, Codex plugin scaffolding

## 1) Problem

Adding voice control to an existing app is still fragmented work. Teams need a runtime action model, a UI surface, ElevenLabs session wiring, environment setup, and host-specific integration code. Most teams do not want to assemble that stack from scratch for each React or Electron app.

## 2) Target User

Primary user: an engineer integrating voice control into a supported React app host.

Out of scope: non-React frameworks, native mobile apps, and teams looking for a hosted backend or a full agent platform.

## 3) Outcome

If this works, a host app can adopt a command-palette-style voice interface and a conversation widget with a small API surface and a scaffold path that handles the repetitive setup.

## 4) Success Signals

- Leading indicator: the scaffold script can detect and wire supported host apps without manual file hunting.
- Lagging indicator: teams can add local voice actions and reach a working demo with only environment values and light host-specific customization.
- Manual acceptance check: `pnpm test`, `pnpm typecheck`, and `pnpm build` all pass, and the generated scaffold includes provider wiring plus ElevenLabs config stubs.

## 5) Constraints

- Technical: v1 supports Next.js App Router, Vite React, and Electron React only.
- Timeline: current repo is early-stage and optimized for a strong foundation rather than broad framework coverage.
- Compliance / policy: API keys must stay server-side in production, and the Next.js scaffold must model signed URL retrieval instead of client-side secrets.

## 6) Non-Goals

- This effort will not provide a generic framework-agnostic runtime beyond the current React and Electron surface.
- This effort will not ship a production-ready backend for issuing ElevenLabs signed URLs or managing tenant auth.

## 7) Assumptions

- The main adoption path is “existing app first,” not greenfield app generation.
- A hybrid action model is more useful than pure agent routing because host apps need deterministic local actions for common commands.

## 8) Open Questions

- How opinionated should the packaged UI become versus staying as a thin, replaceable default shell?
- Should the scaffold eventually support monorepo hosts with package manager and app-path discovery beyond a single `--cwd` target?
