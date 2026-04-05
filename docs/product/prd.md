# PRD: 11anything

Date: 2026-04-03
Repository: 11anything-codex-plugin
Working stack: TypeScript monorepo, pnpm workspace, React 19, Vitest, ElevenLabs React SDK, Electron helpers, Codex plugin scaffolding

## Problem Statement

Teams that want voice control in React or Electron apps typically need to piece together UI, session management, action routing, environment configuration, and host-specific wiring. That slows adoption and produces inconsistent runtime behavior across apps.

## Goals

- Provide a package-first voice runtime with a small, explicit API for local actions and ElevenLabs-backed conversations.
- Provide a Codex plugin that scaffolds the repetitive integration work for supported host apps.

## Non-Goals

- Support non-React frameworks in v1.
- Replace host-app business logic or define a hosted action backend.

## Users and Context

- Primary user: frontend or product engineers integrating voice control into an existing app.
- Secondary user: AI-assisted developer workflows using the Codex plugin to automate app setup.
- Key usage context: teams want `cmd-k` style command surfaces, voice-triggered app actions, and a faster path from “idea” to working demo.

## Requirements

### Functional

1. Expose a core runtime that can register actions, rank intent matches, require confirmation for destructive actions, and fall back to agent delegation when no local action matches.
2. Expose React bindings and default UI for a voice palette and a conversation widget.
3. Expose Electron helpers for global shortcut registration and renderer-window focus/open bridging.
4. Expose a scaffold script that detects Next.js, Vite React, and Electron React hosts and writes the minimum integration files.
5. Generate environment stubs and production-safe guidance for ElevenLabs signed URL usage in the Next.js path.

### Non-Functional

1. Performance: local intent resolution should remain lightweight and synchronous for common paths.
2. Reliability: unsupported hosts should fail with a direct, readable error instead of partial writes.
3. Accessibility: the default React UI should use semantic controls and keyboard-accessible flows.
4. Security: production templates must avoid placing ElevenLabs API keys in client code.

## Acceptance Criteria

1. Given a registered local action, when a user enters a strong matching command, then the core controller executes that action locally and records the execution result.
2. Given a destructive action, when the user triggers it without confirmation, then the controller blocks execution and records a pending confirmation state.
3. Given a supported host app, when the scaffold script runs, then dependencies, config files, mount points, and environment stubs are added for that host.
4. Given microphone denial with text fallback enabled, when a voice session starts, then the React provider switches to text fallback instead of failing hard.

## UX Notes

- Key user flow: open palette -> speak or type command -> resolve local action or delegate -> inspect result or transcript.
- Empty and error states: empty transcript, unsupported host detection, missing ElevenLabs env vars, microphone denial, failed agent delegation.
- Analytics events: not yet implemented; likely future events are palette opened, voice session started, action executed, action delegated, and fallback enabled.

## Rollout and Measurement

- Rollout strategy: local development first, then package publishing and plugin distribution once API surfaces settle.
- Success metric: a supported host app can be scaffolded and customized with minimal manual edits.
- Guardrail metric: scaffold failures or broken host app entrypoints after integration stay near zero.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| ElevenLabs SDK API drift | Medium | keep the runtime adapter thin and cover the React bridge with focused tests |
| Scaffold writes do not match real host app structure | High | keep detection narrow, fail early, and add fixture-based tests per supported host |
| Default UI becomes too opinionated for adopters | Medium | keep packaged styling replaceable and core APIs headless-first |
