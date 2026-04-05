# Use Cases: 11anything

Date: 2026-04-03
Repository: 11anything-codex-plugin

## Primary Use Cases

### UC-1: Scaffold voice control into a Next.js app

- Actor: frontend engineer
- Trigger: run the `11anything` scaffold against a Next.js App Router project
- Preconditions: target app has `package.json` and `app/layout.tsx` or `src/app/layout.tsx`
- Main flow:
1. The script detects `next` in dependencies.
2. The script adds `@11anything/core` and `@11anything/react`.
3. The script writes config, actions, mount, provider, and a signed URL route template.
4. The script updates `layout.tsx` to wrap app content with the voice provider while the generated provider mounts the default voice UI.
- Expected result: the app has a working default integration path and env placeholders.

### UC-2: Execute a local action from the voice palette

- Actor: end user inside a host app
- Trigger: open the palette and issue a known command such as “open settings”
- Preconditions: the host app registered at least one action through the provider
- Main flow:
1. The palette opens with the keyboard shortcut.
2. The controller ranks the input against registered actions.
3. The best matching action is executed locally.
4. The runtime stores the execution result and clears the active transcript.
- Expected result: the command runs deterministically without agent routing.

## Edge Cases

### EC-1

- Scenario: the user denies microphone permission
- System behavior: the provider records permission denial and switches to text fallback when configured
- User-visible response: the UI indicates text fallback instead of silently failing

### EC-2

- Scenario: an action requires confirmation
- System behavior: the controller records a pending confirmation state and blocks execution
- User-visible response: the UI presents confirm/cancel controls

## Failure Cases

### FC-1

- Failure mode: the scaffold targets an unsupported host app
- Detection: dependency detection fails to match Next.js, Vite React, or Electron React
- Recovery path: the script exits with a direct unsupported-host error

### FC-2

- Failure mode: Next.js signed URL route lacks required env vars
- Detection: route handler checks for `ELEVENLABS_AGENT_ID` and `ELEVENLABS_API_KEY`
- Recovery path: route returns a 500 JSON error and the host app supplies the missing values
