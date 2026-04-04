import { spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createElevenLabsUiInstallPlan } from "./elevenlabs-ui.mjs";

const PACKAGE_VERSION = "^0.1.0";

export { ELEVENLABS_UI_COMPONENTS } from "./elevenlabs-ui.mjs";

function getDeps(pkg) {
  return {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {})
  };
}

export function detectHost(pkg) {
  const deps = getDeps(pkg);

  if (deps.next) {
    return "next";
  }

  if (deps.electron && deps.react) {
    return "electron-react";
  }

  if ((deps.vite || pkg.devDependencies?.vite) && deps.react) {
    return "vite-react";
  }

  throw new Error(
    "Unsupported host app. Expected Next.js, Vite React, or Electron React."
  );
}

async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function runCommand(command, cwd) {
  return new Promise((resolve, reject) => {
    const [file, ...args] = command.trim().split(/\s+/);
    const child = spawn(file, args, {
      cwd,
      stdio: "inherit"
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Command failed: ${command}`));
    });
  });
}

function ensureNamedImport(source, moduleName, names) {
  const importPattern = new RegExp(
    `import\\s*\\{([^}]*)\\}\\s*from\\s*["']${moduleName}["'];?`
  );
  const match = source.match(importPattern);

  if (!match) {
    return `import { ${names.join(", ")} } from "${moduleName}";\n${source}`;
  }

  const existingNames = match[1]
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const mergedNames = [...new Set([...existingNames, ...names])];

  return source.replace(match[0], `import { ${mergedNames.join(", ")} } from "${moduleName}";`);
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function writeJson(filePath, payload) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

async function ensureFile(filePath, content) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

async function updateText(filePath, mutate) {
  const current = await readFile(filePath, "utf8");
  const next = mutate(current);
  if (next === current) {
    return false;
  }
  await writeFile(filePath, next);
  return true;
}

function addDependency(pkg, field, name, version = PACKAGE_VERSION) {
  const next = { ...(pkg[field] ?? {}) };
  if (!next[name]) {
    next[name] = version;
  }
  pkg[field] = next;
}

function appendEnvBlock(current) {
  const lines = current ? current.trimEnd().split("\n") : [];
  const wanted = [
    "NEXT_PUBLIC_ELEVENLABS_AGENT_ID=agent_demo",
    "VITE_ELEVENLABS_AGENT_ID=agent_demo",
    "ELEVENLABS_AGENT_ID=agent_demo",
    "ELEVENLABS_API_KEY="
  ];

  for (const line of wanted) {
    if (!lines.includes(line)) {
      lines.push(line);
    }
  }

  return `${lines.join("\n")}\n`;
}

function nextFiles(rootDir) {
  const relativeBase = rootDir === "src" ? "../11anything" : "../11anything";
  return {
    actions: `import type { VoiceAction } from "@11anything/react";

export const voiceActions: VoiceAction[] = [
  {
    id: "open-settings",
    title: "Open settings",
    description: "Demo local action for your app settings.",
    keywords: ["preferences", "configuration"],
    execute: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("11anything:open-settings"));
      }
      return "Opened settings";
    }
  },
  {
    id: "new-note",
    title: "Create note",
    description: "Demo local action for creating content.",
    keywords: ["note", "draft"],
    execute: () => "Created note"
  }
];
`,
    config: `import type { VoiceProviderConfig } from "@11anything/react";

export const voiceConfig: VoiceProviderConfig = {
  agentId: process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID ?? "agent_demo",
  textOnlyFallback: true,
  serverLocation: "us"
};
`,
    mount: `"use client";

import "@11anything/react/styles.css";
import { ConversationWidget, VoicePalette } from "@11anything/react";

export function VoiceMount() {
  return (
    <>
      <VoicePalette />
      <ConversationWidget title="11anything" />
    </>
  );
}
`,
    provider: `"use client";

import type { ReactNode } from "react";
import { VoiceProvider } from "@11anything/react";
import { voiceActions } from "./actions";
import { voiceConfig } from "./config";

export function AppVoiceProvider({ children }: { children: ReactNode }) {
  return (
    <VoiceProvider actions={voiceActions} config={voiceConfig}>
      {children}
    </VoiceProvider>
  );
}
`,
    route: `import { NextResponse } from "next/server";

export async function GET() {
  const agentId =
    process.env.ELEVENLABS_AGENT_ID ??
    process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!agentId || !apiKey) {
    return NextResponse.json(
      { error: "Missing ELEVENLABS_AGENT_ID or ELEVENLABS_API_KEY." },
      { status: 500 }
    );
  }

  const response = await fetch(
    \`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=\${agentId}\`,
    {
      headers: {
        "xi-api-key": apiKey
      }
    }
  );

  if (!response.ok) {
    return NextResponse.json(
      { error: "Failed to fetch ElevenLabs signed URL." },
      { status: 500 }
    );
  }

  const payload = await response.json();
  return NextResponse.json(payload);
}
`,
    layoutImports: `import { AppVoiceProvider } from "${relativeBase}/provider";
import { VoiceMount } from "${relativeBase}/mount";
`
  };
}

function reactRootFiles(prefix = "./11anything") {
  return {
    actions: `import type { VoiceAction } from "@11anything/react";

export const voiceActions: VoiceAction[] = [
  {
    id: "open-settings",
    title: "Open settings",
    description: "Demo local action that opens settings.",
    keywords: ["preferences"],
    execute: () => "Opened settings"
  },
  {
    id: "start-recording",
    title: "Start recording",
    description: "Demo action for recorder workflows.",
    keywords: ["record", "capture"],
    execute: () => "Recording started"
  }
];
`,
    config: `import type { VoiceProviderConfig } from "@11anything/react";

export const voiceConfig: VoiceProviderConfig = {
  agentId:
    (typeof import.meta !== "undefined" &&
      import.meta.env?.VITE_ELEVENLABS_AGENT_ID) ||
    "agent_demo",
  textOnlyFallback: true,
  serverLocation: "us"
};
`,
    mount: `"use client";

import { useEffect } from "react";
import "@11anything/react/styles.css";
import {
  ConversationWidget,
  VoicePalette,
  useVoiceController
} from "@11anything/react";

declare global {
  interface Window {
    elevenAnything?: {
      onOpen?: (callback: () => void) => (() => void) | void;
      focus?: () => Promise<boolean>;
    };
  }
}

export function VoiceMount() {
  const { controller } = useVoiceController();

  useEffect(() => {
    return window.elevenAnything?.onOpen?.(() => controller.openPalette());
  }, [controller]);

  return (
    <>
      <VoicePalette />
      <ConversationWidget title="11anything" />
    </>
  );
}
`,
    root: `import type { ReactNode } from "react";
import { VoiceProvider } from "@11anything/react";
import { voiceActions } from "${prefix}/actions";
import { voiceConfig } from "${prefix}/config";
import { VoiceMount } from "${prefix}/mount";

export function VoiceAppRoot({ children }: { children: ReactNode }) {
  return (
    <VoiceProvider actions={voiceActions} config={voiceConfig}>
      <VoiceMount />
      {children}
    </VoiceProvider>
  );
}
`
  };
}

async function scaffoldNext(cwd, pkg, notes) {
  addDependency(pkg, "dependencies", "@11anything/core");
  addDependency(pkg, "dependencies", "@11anything/react");

  const appRoot = (await exists(path.join(cwd, "src/app"))) ? "src" : "";
  const layoutPath = path.join(cwd, appRoot, "app/layout.tsx");
  if (!(await exists(layoutPath))) {
    throw new Error("Could not find app/layout.tsx for the Next.js host.");
  }

  const voiceRoot = path.join(cwd, appRoot, "11anything");
  const files = nextFiles(appRoot || ".");

  await ensureFile(path.join(voiceRoot, "actions.ts"), files.actions);
  await ensureFile(path.join(voiceRoot, "config.ts"), files.config);
  await ensureFile(path.join(voiceRoot, "mount.tsx"), files.mount);
  await ensureFile(path.join(voiceRoot, "provider.tsx"), files.provider);
  await ensureFile(
    path.join(cwd, appRoot, "app/api/elevenlabs/signed-url/route.ts"),
    files.route
  );

  await updateText(layoutPath, (source) => {
    let nextSource = source;

    if (!nextSource.includes("AppVoiceProvider")) {
      nextSource = `${files.layoutImports}${nextSource}`;
    }

    if (nextSource.includes("<AppVoiceProvider>")) {
      return nextSource;
    }

    return nextSource.replace(
      "{children}",
      "<AppVoiceProvider><VoiceMount />{children}</AppVoiceProvider>"
    );
  });

  notes.push("Next.js provider wiring added to app/layout.tsx.");
}

async function scaffoldVite(cwd, pkg, notes) {
  addDependency(pkg, "dependencies", "@11anything/core");
  addDependency(pkg, "dependencies", "@11anything/react");

  const files = reactRootFiles("./11anything");
  const voiceRoot = path.join(cwd, "src/11anything");
  const mainPath = path.join(cwd, "src/main.tsx");

  if (!(await exists(mainPath))) {
    throw new Error("Could not find src/main.tsx for the Vite host.");
  }

  await ensureFile(path.join(voiceRoot, "actions.ts"), files.actions);
  await ensureFile(path.join(voiceRoot, "config.ts"), files.config);
  await ensureFile(path.join(voiceRoot, "mount.tsx"), files.mount);
  await ensureFile(path.join(voiceRoot, "root.tsx"), files.root);

  await updateText(mainPath, (source) => {
    let nextSource = source;
    if (!nextSource.includes('import { VoiceAppRoot } from "./11anything/root";')) {
      nextSource = `import { VoiceAppRoot } from "./11anything/root";\n${nextSource}`;
    }

    if (nextSource.includes("<VoiceAppRoot>")) {
      return nextSource;
    }

    return nextSource.replace("<App />", "<VoiceAppRoot><App /></VoiceAppRoot>");
  });

  notes.push("Vite React root wrapped with VoiceAppRoot.");
}

async function scaffoldElectron(cwd, pkg, notes) {
  addDependency(pkg, "dependencies", "@11anything/core");
  addDependency(pkg, "dependencies", "@11anything/react");
  addDependency(pkg, "dependencies", "@11anything/electron");

  await scaffoldVite(cwd, pkg, notes);

  const mainPath = path.join(cwd, "electron/main.ts");
  const preloadPath = path.join(cwd, "electron/preload.ts");

  await ensureFile(
    path.join(cwd, "electron/11anything.ts"),
    `import type { BrowserWindow } from "electron";
import {
  bindGlobalShortcut,
  createWindowActionBridge
} from "@11anything/electron";

export function install11anything(mainWindow: BrowserWindow) {
  const bridge = createWindowActionBridge({ browserWindow: mainWindow });
  const shortcut = bindGlobalShortcut({
    open: () => bridge.focus()
  });

  return { bridge, shortcut };
}
`
  );

  if (await exists(mainPath)) {
    await updateText(mainPath, (source) => {
      let nextSource = source;
      if (!nextSource.includes('import { install11anything } from "./11anything";')) {
        nextSource = `import { install11anything } from "./11anything";\n${nextSource}`;
      }

      if (!nextSource.includes("install11anything(mainWindow)")) {
        nextSource = nextSource.replace(
          /mainWindow\s*=\s*new BrowserWindow\([\s\S]*?\);\n/,
          (match) => `${match}install11anything(mainWindow);\n`
        );
      }

      return nextSource;
    });
  }

  if (await exists(preloadPath)) {
    await updateText(preloadPath, (source) => {
      let nextSource = source;

      if (nextSource.includes('contextBridge.exposeInMainWorld("elevenAnything"')) {
        return nextSource;
      }

      nextSource = ensureNamedImport(nextSource, "electron", [
        "contextBridge",
        "ipcRenderer"
      ]);

      return `${nextSource}

contextBridge.exposeInMainWorld("elevenAnything", {
  onOpen(callback) {
    const listener = () => callback();
    ipcRenderer.on("11anything:open", listener);
    return () => ipcRenderer.removeListener("11anything:open", listener);
  },
  focus() {
    return ipcRenderer.invoke("11anything:open:focus");
  }
});
`;
    });
  }

  notes.push("Electron shortcut and preload bridge scaffolding added.");
}

export async function scaffold11anything(cwd) {
  const packageJsonPath = path.join(cwd, "package.json");
  const pkg = await readJson(packageJsonPath);
  const host = detectHost(pkg);
  const notes = [];

  if (host === "next") {
    await scaffoldNext(cwd, pkg, notes);
  } else if (host === "vite-react") {
    await scaffoldVite(cwd, pkg, notes);
  } else {
    await scaffoldElectron(cwd, pkg, notes);
  }

  const envPath = path.join(cwd, ".env.example");
  const envContents = (await exists(envPath)) ? await readFile(envPath, "utf8") : "";
  await ensureFile(envPath, appendEnvBlock(envContents));

  await writeJson(packageJsonPath, pkg);
  return { host, notes };
}

export async function installElevenLabsUiComponents(
  cwd,
  {
    components,
    installer = "elevenlabs",
    dryRun = false,
    execute = runCommand
  }
) {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await exists(packageJsonPath))) {
    throw new Error(
      "Could not find package.json in the target directory for component installation."
    );
  }

  const plan = createElevenLabsUiInstallPlan({ components, installer });
  if (!dryRun) {
    for (const command of plan.commands) {
      await execute(command, cwd);
    }
  }

  return {
    installer: plan.installer,
    components: plan.components.map((component) => component.slug),
    commands: plan.commands
  };
}

function readFlag(args, flag) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function withoutFlags(args) {
  const values = new Set(["--cwd", "--installer"]);
  const filtered = [];

  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--dry-run") {
      continue;
    }
    if (values.has(value)) {
      index += 1;
      continue;
    }
    filtered.push(value);
  }

  return filtered;
}

async function main() {
  const args = process.argv.slice(2);
  const cwd = path.resolve(readFlag(args, "--cwd") ?? process.cwd());
  const installer = readFlag(args, "--installer") ?? "elevenlabs";
  const dryRun = args.includes("--dry-run");
  const command = withoutFlags(args);

  if (command[0] === "components" && command[1] === "add") {
    const components = command.slice(2);
    const result = await installElevenLabsUiComponents(cwd, {
      components,
      dryRun,
      installer
    });

    if (dryRun) {
      console.log(
        `Planned ${result.components.length} ElevenLabs UI install command(s) using ${result.installer}.`
      );
    } else {
      console.log(
        `Installed ${result.components.length} ElevenLabs UI component(s) using ${result.installer}.`
      );
    }

    for (const entry of result.commands) {
      console.log(`- ${entry}`);
    }
    return;
  }

  const result = await scaffold11anything(cwd);
  console.log(`Scaffolded 11anything for ${result.host}.`);
  for (const note of result.notes) {
    console.log(`- ${note}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
