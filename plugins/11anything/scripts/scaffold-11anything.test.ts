import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  ELEVENLABS_UI_COMPONENTS,
  installElevenLabsUiComponents,
  scaffold11anything
} from "./scaffold-11anything.mjs";

async function createProject(name, files) {
  const cwd = await mkdtemp(path.join(os.tmpdir(), `11anything-${name}-`));

  await Promise.all(
    Object.entries(files).map(async ([relativePath, contents]) => {
      const filePath = path.join(cwd, relativePath);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, contents);
    })
  );

  return cwd;
}

describe("11anything scaffolder", () => {
  it("covers the full documented ElevenLabs UI component catalog", () => {
    expect(ELEVENLABS_UI_COMPONENTS.map((component) => component.slug)).toEqual([
      "audio-player",
      "bar-visualizer",
      "conversation",
      "conversation-bar",
      "live-waveform",
      "matrix",
      "message",
      "mic-selector",
      "orb",
      "response",
      "scrub-bar",
      "shimmering-text",
      "speech-input",
      "transcript-viewer",
      "voice-button",
      "voice-picker",
      "waveform"
    ]);
  });

  it("scaffolds a Next.js app", async () => {
    const cwd = await createProject("next", {
      "package.json": JSON.stringify(
        {
          name: "next-app",
          dependencies: {
            next: "15.0.0",
            react: "19.1.0",
            "react-dom": "19.1.0"
          }
        },
        null,
        2
      ),
      "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>{children}</body>
    </html>
  );
}
`
    });

    await scaffold11anything(cwd);

    const packageJson = JSON.parse(
      await readFile(path.join(cwd, "package.json"), "utf8")
    );
    const layout = await readFile(path.join(cwd, "app/layout.tsx"), "utf8");

    expect(packageJson.dependencies["@11anything/react"]).toBe("^0.1.0");
    expect(layout).toContain("AppVoiceProvider");
    expect(layout).toContain("VoiceMount");
    expect(
      await readFile(path.join(cwd, "app/api/elevenlabs/signed-url/route.ts"), "utf8")
    ).toContain("get-signed-url");
  });

  it("scaffolds a Vite React app", async () => {
    const cwd = await createProject("vite", {
      "package.json": JSON.stringify(
        {
          name: "vite-app",
          dependencies: {
            react: "19.1.0",
            "react-dom": "19.1.0"
          },
          devDependencies: {
            vite: "6.0.0"
          }
        },
        null,
        2
      ),
      "src/main.tsx": `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
`
    });

    await scaffold11anything(cwd);

    const packageJson = JSON.parse(
      await readFile(path.join(cwd, "package.json"), "utf8")
    );
    const main = await readFile(path.join(cwd, "src/main.tsx"), "utf8");

    expect(packageJson.dependencies["@11anything/core"]).toBe("^0.1.0");
    expect(main).toContain("VoiceAppRoot");
    expect(
      await readFile(path.join(cwd, "src/11anything/root.tsx"), "utf8")
    ).toContain("VoiceProvider");
  });

  it("scaffolds an Electron React app", async () => {
    const cwd = await createProject("electron", {
      "package.json": JSON.stringify(
        {
          name: "electron-app",
          dependencies: {
            electron: "35.0.0",
            react: "19.1.0",
            "react-dom": "19.1.0"
          },
          devDependencies: {
            vite: "6.0.0"
          }
        },
        null,
        2
      ),
      "src/main.tsx": `import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
`,
      "electron/main.ts": `import { BrowserWindow } from "electron";

let mainWindow: BrowserWindow;

function createWindow() {
  mainWindow = new BrowserWindow({});
}
`,
      "electron/preload.ts": `import { contextBridge, ipcRenderer } from "electron";
`
    });

    await scaffold11anything(cwd);

    const packageJson = JSON.parse(
      await readFile(path.join(cwd, "package.json"), "utf8")
    );
    const main = await readFile(path.join(cwd, "electron/main.ts"), "utf8");
    const preload = await readFile(path.join(cwd, "electron/preload.ts"), "utf8");

    expect(packageJson.dependencies["@11anything/electron"]).toBe("^0.1.0");
    expect(main).toContain("install11anything(mainWindow)");
    expect(preload).toContain("elevenAnything");
  });

  it("adds missing Electron preload imports before exposing the bridge", async () => {
    const cwd = await createProject("electron-preload-imports", {
      "package.json": JSON.stringify(
        {
          name: "electron-app",
          dependencies: {
            electron: "35.0.0",
            react: "19.1.0",
            "react-dom": "19.1.0"
          },
          devDependencies: {
            vite: "6.0.0"
          }
        },
        null,
        2
      ),
      "src/main.tsx": `import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
`,
      "electron/main.ts": `import { BrowserWindow } from "electron";

let mainWindow: BrowserWindow;

function createWindow() {
  mainWindow = new BrowserWindow({});
}
`,
      "electron/preload.ts": `const preload = true;
`
    });

    await scaffold11anything(cwd);

    const preload = await readFile(path.join(cwd, "electron/preload.ts"), "utf8");

    expect(preload).toContain('import { contextBridge, ipcRenderer } from "electron";');
    expect(preload).toContain('contextBridge.exposeInMainWorld("elevenAnything"');
  });

  it("expands all ElevenLabs UI components in dry-run mode", async () => {
    const cwd = await createProject("components-all", {
      "package.json": JSON.stringify({ name: "host-app" }, null, 2)
    });

    const result = await installElevenLabsUiComponents(cwd, {
      components: ["all"],
      dryRun: true
    });

    expect(result.installer).toBe("elevenlabs");
    expect(result.commands).toHaveLength(ELEVENLABS_UI_COMPONENTS.length);
    expect(result.commands[0]).toBe(
      "npx @elevenlabs/cli@latest components add audio-player"
    );
    expect(result.commands.at(-1)).toBe(
      "npx @elevenlabs/cli@latest components add waveform"
    );
  });

  it("builds shadcn install commands for requested components", async () => {
    const cwd = await createProject("components-shadcn", {
      "package.json": JSON.stringify({ name: "host-app" }, null, 2)
    });

    const result = await installElevenLabsUiComponents(cwd, {
      components: ["voice-picker", "speech-input"],
      installer: "shadcn",
      dryRun: true
    });

    expect(result.commands).toEqual([
      "npx shadcn@latest add https://ui.elevenlabs.io/r/voice-picker.json",
      "npx shadcn@latest add https://ui.elevenlabs.io/r/speech-input.json"
    ]);
  });

  it("rejects unknown ElevenLabs UI components", async () => {
    const cwd = await createProject("components-invalid", {
      "package.json": JSON.stringify({ name: "host-app" }, null, 2)
    });

    await expect(
      installElevenLabsUiComponents(cwd, {
        components: ["unknown-component"],
        dryRun: true
      })
    ).rejects.toThrow('Unknown ElevenLabs UI component "unknown-component".');
  });
});
