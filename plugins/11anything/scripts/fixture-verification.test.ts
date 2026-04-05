import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  doctor11anything,
  installElevenLabsUiComponents,
  scaffold11anything
} from "./scaffold-11anything.ts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const fixturesRoot = path.join(repoRoot, "plugins/11anything/fixtures");

function resolvePnpmBinary(): string {
  return process.platform === "win32" ? "pnpm.cmd" : "pnpm";
}

async function copyFixture(name: string): Promise<string> {
  const cwd = await mkdtemp(path.join(os.tmpdir(), `11anything-fixture-${name}-`));
  await cp(path.join(fixturesRoot, name), cwd, { recursive: true });
  return cwd;
}

async function writeVerificationFiles(cwd: string): Promise<string> {
  const shimsPath = path.join(cwd, "fixture-shims.d.ts");
  const tsconfigPath = path.join(cwd, "tsconfig.verify.json");

  await writeFile(
    shimsPath,
    `declare module "@11anything/react/styles.css";

interface ImportMeta {
  env?: Record<string, string | undefined>;
}

declare module "next/server" {
  export const NextResponse: {
    json(body: unknown, init?: { status?: number }): unknown;
  };
}

declare module "electron" {
  export class BrowserWindow {
    constructor(options?: unknown);
    focus(): void;
    isMinimized?(): boolean;
    restore?(): void;
    show?(): void;
    webContents: {
      send(channel: string, payload?: unknown): void;
    };
  }

  export const contextBridge: {
    exposeInMainWorld(name: string, api: unknown): void;
  };

  export const ipcRenderer: {
    on(channel: string, listener: (...args: unknown[]) => void): void;
    removeListener(channel: string, listener: (...args: unknown[]) => void): void;
    invoke(channel: string): Promise<boolean>;
  };
}
`
  );

  await writeFile(
    tsconfigPath,
    JSON.stringify(
      {
        extends: path.join(repoRoot, "tsconfig.base.json"),
        compilerOptions: {
          baseUrl: ".",
          noEmit: true,
          typeRoots: [path.join(repoRoot, "node_modules/@types")],
          types: ["node", "react", "react-dom"],
          paths: {
            "@11anything/core": [path.join(repoRoot, "packages/core/src/index.ts")],
            "@11anything/react": [path.join(repoRoot, "packages/react/src/index.ts")],
            "@11anything/react/styles.css": [
              path.join(repoRoot, "packages/react/src/styles.css")
            ],
            "@11anything/electron": [path.join(repoRoot, "packages/electron/src/index.ts")],
            react: [path.join(repoRoot, "node_modules/@types/react/index.d.ts")],
            "react/jsx-runtime": [
              path.join(repoRoot, "node_modules/@types/react/jsx-runtime.d.ts")
            ],
            "react-dom/client": [
              path.join(repoRoot, "node_modules/@types/react-dom/client.d.ts")
            ]
          }
        },
        include: ["**/*.ts", "**/*.tsx", "fixture-shims.d.ts"]
      },
      null,
      2
    )
  );

  return tsconfigPath;
}

async function verifyFixtureTypecheck(cwd: string): Promise<void> {
  const tsconfigPath = await writeVerificationFiles(cwd);
  const result = spawnSync(
    resolvePnpmBinary(),
    ["exec", "tsc", "--noEmit", "-p", tsconfigPath],
    {
      cwd: repoRoot,
      encoding: "utf8"
    }
  );

  if (result.status !== 0) {
    throw new Error(
      [
        "Fixture verification failed.",
        result.stdout.trim(),
        result.stderr.trim()
      ]
        .filter(Boolean)
        .join("\n")
    );
  }
}

describe("fixture verification", () => {
  it("scaffolds and typechecks the Next fixture", async () => {
    const cwd = await copyFixture("next-app");

    expect(await doctor11anything(cwd)).toMatchObject({
      status: "supported",
      host: "next"
    });

    await scaffold11anything(cwd);
    await installElevenLabsUiComponents(cwd, {
      components: ["speech-input", "voice-picker", "conversation-bar"],
      execute: async () => {}
    });

    await verifyFixtureTypecheck(cwd);
    expect(await readFile(path.join(cwd, "app/api/elevenlabs/signed-url/route.ts"), "utf8")).toContain(
      "get-signed-url"
    );
    expect(await readFile(path.join(cwd, "app/11anything/provider.tsx"), "utf8")).toContain(
      "AppVoiceProvider"
    );
    expect(await readFile(path.join(cwd, "app/11anything/mount.tsx"), "utf8")).toContain(
      "VoiceMount"
    );
  });

  it("scaffolds and typechecks the Vite fixture", async () => {
    const cwd = await copyFixture("vite-app");

    expect(await doctor11anything(cwd)).toMatchObject({
      status: "supported",
      host: "vite-react"
    });

    await scaffold11anything(cwd);
    await installElevenLabsUiComponents(cwd, {
      components: ["speech-input", "voice-button", "waveform"],
      execute: async () => {}
    });

    await verifyFixtureTypecheck(cwd);
    expect(await readFile(path.join(cwd, "src/main.tsx"), "utf8")).toContain(
      'import { VoiceAppRoot } from "./11anything/root";'
    );
    expect(await readFile(path.join(cwd, "src/11anything/root.tsx"), "utf8")).toContain(
      "VoiceAppRoot"
    );
  });

  it("scaffolds and typechecks the Electron fixture", async () => {
    const cwd = await copyFixture("electron-app");

    expect(await doctor11anything(cwd)).toMatchObject({
      status: "supported",
      host: "electron-react"
    });

    await scaffold11anything(cwd);
    await installElevenLabsUiComponents(cwd, {
      components: ["voice-button"],
      execute: async () => {}
    });

    await verifyFixtureTypecheck(cwd);
    expect(await readFile(path.join(cwd, "electron/11anything.ts"), "utf8")).toContain(
      "install11anything"
    );
    expect(await readFile(path.join(cwd, "electron/preload.ts"), "utf8")).toContain(
      'contextBridge.exposeInMainWorld("elevenAnything"'
    );
    expect(await readFile(path.join(cwd, "electron/main.ts"), "utf8")).toContain(
      "install11anything(mainWindow)"
    );
  });
});
