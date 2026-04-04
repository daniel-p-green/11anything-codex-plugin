---
name: 11anything-add-voice-control
description: Scaffold 11anything into a Next.js, Vite React, or Electron React app. Use when the user wants a voice command palette, a conversation widget, or ElevenLabs-powered voice actions added to an app.
---

# 11anything Scaffold

Run the bundled scaffold script from this repo:

```bash
node plugins/11anything/scripts/scaffold-11anything.mjs --cwd /absolute/path/to/app
```

## Supported hosts

- Next.js App Router
- Vite React
- Electron with a React renderer

## What the scaffold adds

- `@11anything/react` and `@11anything/core`
- `@11anything/electron` for Electron apps
- voice config, sample actions, provider wiring, and mount points
- `.env.example` with ElevenLabs variables
- Next.js signed URL route template
- Electron shortcut and preload bridge helpers

## Follow-up

After scaffolding:

1. Run the host app package manager install.
2. Fill in `ELEVENLABS_AGENT_ID` for demos.
3. Replace the sample local actions with app-specific commands.

