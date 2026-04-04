# 11anything

`11anything` adds a voice command palette and conversation widget to React web and Electron apps, with a Codex plugin that scaffolds the integration into host apps.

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

Supported hosts:

- Next.js App Router
- Vite React
- Electron with a React renderer

## Packages

- `@11anything/core`: headless action registry, controller, and ElevenLabs session adapter.
- `@11anything/react`: `VoiceProvider`, `VoicePalette`, `ConversationWidget`, hooks, and default styles.
- `@11anything/electron`: global shortcut and window bridge helpers for Electron shells.

## Workspace

- [packages/core](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/packages/core): core runtime and action execution model.
- [packages/react](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/packages/react): React bindings and UI components.
- [packages/electron](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/packages/electron): Electron integration helpers.
- [plugins/11anything](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/plugins/11anything): Codex plugin manifest, skill, and scaffold script.

## Plugin

The `11anything` Codex plugin is installer-only. It does not run voice sessions itself.

The scaffold adds:

- package dependencies for the detected host
- sample voice config and local actions
- provider wiring and UI mount points
- `.env.example` entries for ElevenLabs configuration
- a signed URL route template for Next.js
- preload and shortcut wiring for Electron

## Related Files

- [plugins/11anything/.codex-plugin/plugin.json](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/plugins/11anything/.codex-plugin/plugin.json)
- [plugins/11anything/skills/add-voice-control/SKILL.md](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/plugins/11anything/skills/add-voice-control/SKILL.md)
- [plugins/11anything/scripts/scaffold-11anything.mjs](/Users/danielgreen/Documents/GitHub/descript-codex-plugin/plugins/11anything/scripts/scaffold-11anything.mjs)

**Starting a new project?** Start with `@11anything/react` for the runtime UI, then use the Codex plugin only when you want setup automation for an existing app.
