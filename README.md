# 11anything

`11anything` is a package-first way to add voice UI for supported React apps. It includes a Codex plugin that scaffolds the integration into verified host apps and can install the official ElevenLabs UI component catalog into those apps.

## Current Fit

- Best fit today: teams shipping voice controls into Next.js, Vite React, or Electron React apps.
- Product shape: deterministic local actions first, ElevenLabs-backed conversation fallback second.
- Not yet: a universal drop-in package for every framework or native app shell.

## Quickstart

Install workspace dependencies:

```bash
pnpm install
```

Run the local checks:

```bash
pnpm test
pnpm typecheck
pnpm build
```

Scaffold `11anything` into a host app:

```bash
node plugins/11anything/scripts/scaffold-11anything.mjs --cwd /path/to/app
```

Plan or install official ElevenLabs UI components into a host app:

```bash
node plugins/11anything/scripts/scaffold-11anything.mjs components add voice-picker speech-input --cwd /path/to/app
node plugins/11anything/scripts/scaffold-11anything.mjs components add all --cwd /path/to/app --dry-run
node plugins/11anything/scripts/scaffold-11anything.mjs components add orb --cwd /path/to/app --installer shadcn
```

Inspect whether a target app is installable before writing files:

```bash
node plugins/11anything/scripts/scaffold-11anything.mjs doctor --cwd /path/to/app
node plugins/11anything/scripts/scaffold-11anything.mjs doctor --cwd /path/to/app --json
```

When the target app matches a supported host, `components add` now also scaffolds host-local starter files under `11anything/elevenlabs-ui` or `src/11anything/elevenlabs-ui`, plus Next.js API routes for components that need server-backed tokens or voice data.

supported hosts: Next App Router, Vite React, Electron React

The scaffolder now fails fast with explicit diagnostics when it cannot safely update the detected host files. Today that means:

- Next.js hosts must expose a literal `{children}` placeholder in `app/layout.tsx` or `src/app/layout.tsx`.
- Vite and Electron renderer hosts must mount a literal `<App />` in `src/main.tsx`.
- Electron hosts must provide both `electron/main.ts` and `electron/preload.ts`.

## Packages

- `@11anything/core`: headless action registry, controller, and ElevenLabs session adapter.
- `@11anything/react`: `VoiceProvider`, `VoicePalette`, `ConversationWidget`, hooks, and default styles.
- `@11anything/electron`: global shortcut and window bridge helpers for Electron shells.

## Workspace

- [packages/core](./packages/core): core runtime and action execution model.
- [packages/react](./packages/react): React bindings and UI components.
- [packages/electron](./packages/electron): Electron integration helpers.
- [plugins/11anything](./plugins/11anything): Codex plugin manifest, skill, and scaffold script.

## Plugin

The `11anything` Codex plugin is installer-only. It does not run voice sessions itself.

The scaffold adds:

- package dependencies for the detected host
- sample voice config and local actions
- provider wiring and UI mount points
- `.env.example` entries for ElevenLabs configuration
- a signed URL route template for Next.js
- preload and shortcut wiring for Electron

The component installer supports the full documented ElevenLabs UI catalog:

- `audio-player`
- `bar-visualizer`
- `conversation`
- `conversation-bar`
- `live-waveform`
- `matrix`
- `message`
- `mic-selector`
- `orb`
- `response`
- `scrub-bar`
- `shimmering-text`
- `speech-input`
- `transcript-viewer`
- `voice-button`
- `voice-picker`
- `waveform`

For server-backed components:

- `speech-input` scaffolds a starter plus a Scribe token helper. In Next.js hosts it also writes `app/api/elevenlabs/scribe-token/route.ts` or `src/app/api/elevenlabs/scribe-token/route.ts`.
- `voice-picker` scaffolds a starter plus a voice-fetching helper. In Next.js hosts it also writes `app/api/elevenlabs/voices/route.ts` or `src/app/api/elevenlabs/voices/route.ts`.

For starter imports, the component installer currently supports these host-local UI roots:

- `components/ui`
- `src/components/ui`

If neither directory exists, the installer stops and tells you which paths it expected instead of generating broken starter imports.

## Related Files

- [plugins/11anything/.codex-plugin/plugin.json](./plugins/11anything/.codex-plugin/plugin.json)
- [plugins/11anything/skills/add-voice-control/SKILL.md](./plugins/11anything/skills/add-voice-control/SKILL.md)
- [plugins/11anything/scripts/scaffold-11anything.mjs](./plugins/11anything/scripts/scaffold-11anything.mjs)

**Starting a new project?** Start with `@11anything/react` for the runtime UI, then use the Codex plugin only when you want setup automation for an existing app.
