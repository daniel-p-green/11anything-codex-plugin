import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  doctor11anything,
  ELEVENLABS_UI_COMPONENTS,
  installElevenLabsUiComponents,
  runCli,
  scaffold11anything
} from "./scaffold-11anything.ts";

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

async function runCliForTest(argv) {
  const stdout = [];
  const stderr = [];
  const exitCode = await runCli(argv, {
    stdout: (line) => {
      stdout.push(line);
    },
    stderr: (line) => {
      stderr.push(line);
    }
  });

  return { exitCode, stdout, stderr };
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
    const provider = await readFile(path.join(cwd, "app/11anything/provider.tsx"), "utf8");

    expect(packageJson.dependencies["@11anything/react"]).toBe("^0.1.0");
    expect(layout).toContain("AppVoiceProvider");
    expect(layout).not.toContain("VoiceMount");
    expect(layout).toContain("<AppVoiceProvider>{children}</AppVoiceProvider>");
    expect(provider).toContain("<VoiceMount />");
    expect(provider.match(/<VoiceMount \/>/g)).toHaveLength(1);
    expect(
      await readFile(path.join(cwd, "app/11anything/config.ts"), "utf8")
    ).toContain('signedUrlEndpoint: "/api/elevenlabs/signed-url"');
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

  it("is idempotent when scaffolding the same Vite app twice", async () => {
    const cwd = await createProject("vite-idempotent", {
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
    const second = await scaffold11anything(cwd);
    const main = await readFile(path.join(cwd, "src/main.tsx"), "utf8");

    expect(second.notes).toContain("Vite React root already wrapped with VoiceAppRoot.");
    expect(main.match(/<VoiceAppRoot><App \/><\/VoiceAppRoot>/g)).toHaveLength(1);
  });

  it("fails fast when Next.js layout has no safe insertion point", async () => {
    const cwd = await createProject("next-unsupported-layout", {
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
      <body>{renderChildren(children)}</body>
    </html>
  );
}
`
    });

    await expect(scaffold11anything(cwd)).rejects.toThrow("safe insertion point");
  });

  it("fails fast when Vite main.tsx has no supported App mount shape", async () => {
    const cwd = await createProject("vite-unsupported-root", {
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
      "src/main.tsx": `import ReactDOM from "react-dom/client";
import { App } from "./App";

const root = ReactDOM.createRoot(document.getElementById("root")!);
root.render(<App></App>);
`
    });

    await expect(scaffold11anything(cwd)).rejects.toThrow("safe insertion point");
  });

  it("fails fast when Electron preload bridge file is missing", async () => {
    const cwd = await createProject("electron-missing-preload", {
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
`
    });

    await expect(scaffold11anything(cwd)).rejects.toThrow("electron/preload.ts");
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

  it("scaffolds Next.js starter files and backend routes for server-backed components", async () => {
    const cwd = await createProject("components-next-integration", {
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
`,
      "src/components/ui/speech-input.tsx": `export const SpeechInput = () => null;
export const SpeechInputCancelButton = () => null;
export const SpeechInputPreview = () => null;
export const SpeechInputRecordButton = () => null;
`,
      "src/components/ui/voice-picker.tsx": `export const VoicePicker = () => null;
`,
      "src/components/ui/conversation-bar.tsx": `export const ConversationBar = () => null;
`
    });
    const executed = [];

    const result = await installElevenLabsUiComponents(cwd, {
      components: ["speech-input", "voice-picker", "conversation-bar"],
      execute: async (command) => {
        executed.push(command);
      }
    });

    expect(result.host).toBe("next");
    expect(executed).toHaveLength(3);
    expect(result.integrationFiles).toEqual(
      expect.arrayContaining([
        "11anything/elevenlabs-ui/speech-input-starter.tsx",
        "11anything/elevenlabs-ui/voice-picker-starter.tsx",
        "11anything/elevenlabs-ui/conversation-bar-starter.tsx",
        "11anything/elevenlabs-ui/client.ts",
        "11anything/elevenlabs-ui/README.md",
        "app/api/elevenlabs/scribe-token/route.ts",
        "app/api/elevenlabs/voices/route.ts"
      ])
    );

    expect(
      await readFile(
        path.join(cwd, "11anything/elevenlabs-ui/speech-input-starter.tsx"),
        "utf8"
      )
    ).toContain('../../src/components/ui/speech-input');
    expect(
      await readFile(
        path.join(cwd, "11anything/elevenlabs-ui/speech-input-starter.tsx"),
        "utf8"
      )
    ).toContain("getScribeToken");
    expect(
      await readFile(path.join(cwd, "app/api/elevenlabs/scribe-token/route.ts"), "utf8")
    ).toContain("get-realtime-token");
    expect(
      await readFile(path.join(cwd, "app/api/elevenlabs/voices/route.ts"), "utf8")
    ).toContain("/v1/voices");
  });

  it("scaffolds Vite starter files and client helpers for follow-up backend wiring", async () => {
    const cwd = await createProject("components-vite-integration", {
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
`,
      "components/ui/speech-input.tsx": `export const SpeechInput = () => null;
export const SpeechInputCancelButton = () => null;
export const SpeechInputPreview = () => null;
export const SpeechInputRecordButton = () => null;
`,
      "components/ui/voice-button.tsx": `export const VoiceButton = () => null;
export type VoiceButtonState = "idle" | "recording" | "processing";
`,
      "components/ui/waveform.tsx": `export const StaticWaveform = () => null;
`
    });

    const result = await installElevenLabsUiComponents(cwd, {
      components: ["speech-input", "voice-button", "waveform"],
      execute: async () => {}
    });

    expect(result.host).toBe("vite-react");
    expect(result.integrationFiles).toEqual(
      expect.arrayContaining([
        "src/11anything/elevenlabs-ui/speech-input-starter.tsx",
        "src/11anything/elevenlabs-ui/voice-button-starter.tsx",
        "src/11anything/elevenlabs-ui/waveform-starter.tsx",
        "src/11anything/elevenlabs-ui/client.ts",
        "src/11anything/elevenlabs-ui/README.md"
      ])
    );

    expect(
      await readFile(path.join(cwd, "src/11anything/elevenlabs-ui/client.ts"), "utf8")
    ).toContain("/api/elevenlabs/scribe-token");
    expect(
      await readFile(
        path.join(cwd, "src/11anything/elevenlabs-ui/voice-button-starter.tsx"),
        "utf8"
      )
    ).toContain('../../../components/ui/voice-button');
    expect(
      await readFile(path.join(cwd, "src/11anything/elevenlabs-ui/README.md"), "utf8")
    ).toContain("Add matching backend endpoints");
  });

  it("writes starter files under src for Next.js src/app hosts", async () => {
    const cwd = await createProject("components-next-src-app", {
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
      "src/app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>{children}</body>
    </html>
  );
}
`,
      "src/components/ui/voice-picker.tsx": `export const VoicePicker = () => null;
`
    });

    const result = await installElevenLabsUiComponents(cwd, {
      components: ["voice-picker"],
      execute: async () => {}
    });

    expect(result.integrationFiles).toEqual(
      expect.arrayContaining([
        "src/11anything/elevenlabs-ui/voice-picker-starter.tsx",
        "src/11anything/elevenlabs-ui/client.ts",
        "src/11anything/elevenlabs-ui/README.md",
        "src/app/api/elevenlabs/voices/route.ts"
      ])
    );

    expect(
      await readFile(
        path.join(cwd, "src/11anything/elevenlabs-ui/voice-picker-starter.tsx"),
        "utf8"
      )
    ).toContain('../../components/ui/voice-picker');
  });

  it("fails clearly when no supported ElevenLabs UI component directory can be detected", async () => {
    const cwd = await createProject("components-missing-ui-root", {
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

    await expect(
      installElevenLabsUiComponents(cwd, {
        components: ["voice-button"],
        execute: async () => {}
      })
    ).rejects.toThrow("component directory");
  });
});

describe("11anything doctor", () => {
  it("returns supported for a supported Next.js host with all required checks", async () => {
    const cwd = await createProject("doctor-next-supported", {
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
`,
      "components/ui/voice-button.tsx": `export const VoiceButton = () => null;
`
    });

    const result = await doctor11anything(cwd);

    expect(result.status).toBe("supported");
    expect(result.host).toBe("next");
    expect(result.summary).toContain("supported");
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "package-json", status: "pass" }),
        expect.objectContaining({ id: "host-detection", status: "pass" }),
        expect.objectContaining({ id: "next-layout", status: "pass" }),
        expect.objectContaining({ id: "component-dir", status: "pass" }),
        expect.objectContaining({ id: "vite-root", status: "skip" }),
        expect.objectContaining({ id: "electron-main", status: "skip" }),
        expect.objectContaining({ id: "electron-preload", status: "skip" })
      ])
    );
  });

  it("returns blocked when a supported host is missing a supported component directory", async () => {
    const cwd = await createProject("doctor-vite-missing-component-dir", {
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
      "src/main.tsx": `import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
`
    });

    const result = await doctor11anything(cwd);

    expect(result.status).toBe("blocked");
    expect(result.host).toBe("vite-react");
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "vite-root", status: "pass" }),
        expect.objectContaining({ id: "component-dir", status: "fail" })
      ])
    );
  });

  it("returns unsupported for a non-supported app host", async () => {
    const cwd = await createProject("doctor-unsupported-host", {
      "package.json": JSON.stringify(
        {
          name: "plain-node-app",
          dependencies: {
            express: "5.1.0"
          }
        },
        null,
        2
      )
    });

    const result = await doctor11anything(cwd);

    expect(result.status).toBe("unsupported");
    expect(result.host).toBeNull();
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "package-json", status: "pass" }),
        expect.objectContaining({ id: "host-detection", status: "fail" })
      ])
    );
  });

  it("prints JSON-only doctor output and returns exit code 1 for blocked hosts", async () => {
    const cwd = await createProject("doctor-json-blocked", {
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
      <body>{renderChildren(children)}</body>
    </html>
  );
}
`,
      "components/ui/voice-button.tsx": `export const VoiceButton = () => null;
`
    });

    const result = await runCliForTest(["doctor", "--cwd", cwd, "--json"]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toEqual([]);
    expect(result.stdout).toHaveLength(1);
    expect(JSON.parse(result.stdout[0])).toMatchObject({
      status: "blocked",
      host: "next"
    });
  });

  it("prints human-readable doctor output and returns exit code 2 for unsupported hosts", async () => {
    const cwd = await createProject("doctor-human-unsupported", {
      "package.json": JSON.stringify(
        {
          name: "plain-node-app",
          dependencies: {
            express: "5.1.0"
          }
        },
        null,
        2
      )
    });

    const result = await runCliForTest(["doctor", "--cwd", cwd]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toEqual([]);
    expect(result.stdout[0]).toContain("unsupported");
    expect(result.stdout.some((line) => line.includes("host-detection"))).toBe(true);
    expect(result.stdout.some((line) => line.startsWith("Next step:"))).toBe(true);
  });
});
