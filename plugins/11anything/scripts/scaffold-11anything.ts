import { spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createElevenLabsUiInstallPlan,
  ELEVENLABS_UI_COMPONENTS,
  type ElevenLabsUiInstaller
} from "./elevenlabs-ui.ts";
import {
  planElevenLabsUiIntegrations,
  type SupportedHost
} from "./elevenlabs-ui-integrations.ts";

const PACKAGE_VERSION = "^0.1.0";

interface PackageJsonShape {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

type RewriteOutcome =
  | { kind: "updated"; value: string }
  | { kind: "already-present" }
  | { kind: "insertion-point-missing"; reason: string };

export interface ScaffoldResult {
  host: SupportedHost;
  notes: string[];
}

export interface InstallResult {
  installer: ElevenLabsUiInstaller;
  host: SupportedHost | null;
  components: string[];
  commands: string[];
  integrationFiles: string[];
  notes: string[];
}

export { ELEVENLABS_UI_COMPONENTS };

function getDeps(pkg: PackageJsonShape): Record<string, string> {
  return {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {})
  };
}

export function detectHost(pkg: PackageJsonShape): SupportedHost {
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

function detectHostIfSupported(pkg: PackageJsonShape): SupportedHost | null {
  try {
    return detectHost(pkg);
  } catch {
    return null;
  }
}

async function exists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function runCommand(command: string, cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const [file, ...args] = command.trim().split(/\s+/);
    if (!file) {
      reject(new Error("Cannot run an empty command."));
      return;
    }

    const child = spawn(file, args, {
      cwd,
      stdio: "inherit"
    });

    child.on("error", reject);
    child.on("exit", (code: number | null) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Command failed: ${command}`));
    });
  });
}

function createInsertionPointError(filePath: string, reason: string): Error {
  return new Error(`Could not find a safe insertion point in ${filePath}: ${reason}`);
}

function ensureNamedImport(
  source: string,
  moduleName: string,
  names: readonly string[]
): string {
  const importPattern = new RegExp(
    `import\\s*\\{([^}]*)\\}\\s*from\\s*["']${moduleName}["'];?`
  );
  const match = source.match(importPattern);

  if (!match) {
    return `import { ${names.join(", ")} } from "${moduleName}";\n${source}`;
  }

  const existingNames = (match[1] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const mergedNames = [...new Set([...existingNames, ...names])];

  return source.replace(
    match[0],
    `import { ${mergedNames.join(", ")} } from "${moduleName}";`
  );
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function writeJson(filePath: string, payload: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

async function ensureFile(filePath: string, content: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

async function updateText(
  filePath: string,
  mutate: (current: string) => RewriteOutcome
): Promise<"applied" | "already-present" | false> {
  const current = await readFile(filePath, "utf8");
  const result = mutate(current);
  if (result.kind === "insertion-point-missing") {
    throw createInsertionPointError(filePath, result.reason);
  }
  if (result.kind === "already-present") {
    return "already-present";
  }

  const next = result.value;
  if (next === current) {
    return false;
  }

  await writeFile(filePath, next);
  return "applied";
}

function addDependency(
  pkg: PackageJsonShape,
  field: "dependencies" | "devDependencies",
  name: string,
  version = PACKAGE_VERSION
): void {
  const next = { ...(pkg[field] ?? {}) };
  if (!next[name]) {
    next[name] = version;
  }
  pkg[field] = next;
}

function appendEnvBlock(current: string): string {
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

function nextFiles(): {
  actions: string;
  config: string;
  mount: string;
  provider: string;
  route: string;
  layoutImports: string;
} {
  const relativeBase = "./11anything";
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
  signedUrlEndpoint: "/api/elevenlabs/signed-url",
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
  const agentId = process.env.ELEVENLABS_AGENT_ID;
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

function reactRootFiles(prefix = "./11anything"): {
  actions: string;
  config: string;
  mount: string;
  root: string;
} {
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
import { voiceActions } from "./actions";
import { voiceConfig } from "./config";
import { VoiceMount } from "./mount";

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

async function scaffoldNext(
  cwd: string,
  pkg: PackageJsonShape,
  notes: string[]
): Promise<void> {
  addDependency(pkg, "dependencies", "@11anything/core");
  addDependency(pkg, "dependencies", "@11anything/react");

  const appRoot = (await exists(path.join(cwd, "src/app"))) ? "src" : "";
  const layoutPath = path.join(cwd, appRoot, "app/layout.tsx");
  if (!(await exists(layoutPath))) {
    throw new Error("Could not find app/layout.tsx for the Next.js host.");
  }

  const voiceRoot = path.join(cwd, appRoot, "app/11anything");
  const files = nextFiles();

  await ensureFile(path.join(voiceRoot, "actions.ts"), files.actions);
  await ensureFile(path.join(voiceRoot, "config.ts"), files.config);
  await ensureFile(path.join(voiceRoot, "mount.tsx"), files.mount);
  await ensureFile(path.join(voiceRoot, "provider.tsx"), files.provider);
  await ensureFile(
    path.join(cwd, appRoot, "app/api/elevenlabs/signed-url/route.ts"),
    files.route
  );

  const layoutResult = await updateText(layoutPath, (source) => {
    if (
      source.includes('import { AppVoiceProvider } from "./11anything/provider";') &&
      source.includes("<AppVoiceProvider><VoiceMount />{children}</AppVoiceProvider>")
    ) {
      return { kind: "already-present" };
    }

    if (!source.includes("{children}")) {
      return {
        kind: "insertion-point-missing",
        reason: "expected a literal {children} placeholder in app/layout.tsx"
      };
    }

    let nextSource = source;

    if (!nextSource.includes("AppVoiceProvider")) {
      nextSource = `${files.layoutImports}${nextSource}`;
    }

    nextSource = nextSource.replace(
      "{children}",
      "<AppVoiceProvider><VoiceMount />{children}</AppVoiceProvider>"
    );

    if (!nextSource.includes("<AppVoiceProvider><VoiceMount />{children}</AppVoiceProvider>")) {
      return {
        kind: "insertion-point-missing",
        reason: "failed to wrap children with AppVoiceProvider in app/layout.tsx"
      };
    }

    return { kind: "updated", value: nextSource };
  });

  notes.push(
    layoutResult === "already-present"
      ? "Next.js provider wiring already present in app/layout.tsx."
      : "Next.js provider wiring added to app/layout.tsx."
  );
}

async function scaffoldVite(
  cwd: string,
  pkg: PackageJsonShape,
  notes: string[]
): Promise<void> {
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

  const mainResult = await updateText(mainPath, (source) => {
    if (
      source.includes('import { VoiceAppRoot } from "./11anything/root";') &&
      source.includes("<VoiceAppRoot><App /></VoiceAppRoot>")
    ) {
      return { kind: "already-present" };
    }

    if (!source.includes("<App />")) {
      return {
        kind: "insertion-point-missing",
        reason: 'expected the Vite root to render a literal "<App />" mount'
      };
    }

    let nextSource = source;
    if (!nextSource.includes('import { VoiceAppRoot } from "./11anything/root";')) {
      nextSource = `import { VoiceAppRoot } from "./11anything/root";\n${nextSource}`;
    }

    nextSource = nextSource.replace("<App />", "<VoiceAppRoot><App /></VoiceAppRoot>");

    if (!nextSource.includes("<VoiceAppRoot><App /></VoiceAppRoot>")) {
      return {
        kind: "insertion-point-missing",
        reason: "failed to wrap the App mount with VoiceAppRoot in src/main.tsx"
      };
    }

    return { kind: "updated", value: nextSource };
  });

  notes.push(
    mainResult === "already-present"
      ? "Vite React root already wrapped with VoiceAppRoot."
      : "Vite React root wrapped with VoiceAppRoot."
  );
}

async function scaffoldElectron(
  cwd: string,
  pkg: PackageJsonShape,
  notes: string[]
): Promise<void> {
  addDependency(pkg, "dependencies", "@11anything/core");
  addDependency(pkg, "dependencies", "@11anything/react");
  addDependency(pkg, "dependencies", "@11anything/electron");

  await scaffoldVite(cwd, pkg, notes);

  const mainPath = path.join(cwd, "electron/main.ts");
  const preloadPath = path.join(cwd, "electron/preload.ts");

  if (!(await exists(mainPath))) {
    throw new Error("Could not find electron/main.ts for the Electron host.");
  }

  if (!(await exists(preloadPath))) {
    throw new Error("Could not find electron/preload.ts for the Electron host.");
  }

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
    open: () => {
      bridge.focus();
    }
  });

  return { bridge, shortcut };
}
`
  );

  const mainResult = await updateText(mainPath, (source) => {
    if (
      source.includes('import { install11anything } from "./11anything";') &&
      source.includes("install11anything(mainWindow)")
    ) {
      return { kind: "already-present" };
    }

    if (!/mainWindow\s*=\s*new BrowserWindow\([\s\S]*?\);\n/.test(source)) {
      return {
        kind: "insertion-point-missing",
        reason: "expected a mainWindow = new BrowserWindow(...) assignment in electron/main.ts"
      };
    }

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

    if (!nextSource.includes("install11anything(mainWindow)")) {
      return {
        kind: "insertion-point-missing",
        reason: "failed to add install11anything(mainWindow) after BrowserWindow creation"
      };
    }

    return { kind: "updated", value: nextSource };
  });

  const preloadResult = await updateText(preloadPath, (source) => {
    if (source.includes('contextBridge.exposeInMainWorld("elevenAnything"')) {
      return { kind: "already-present" };
    }

    let nextSource = ensureNamedImport(source, "electron", [
      "contextBridge",
      "ipcRenderer"
    ]);

    nextSource = `${nextSource}

contextBridge.exposeInMainWorld("elevenAnything", {
  onOpen(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on("11anything:open", listener);
    return () => ipcRenderer.removeListener("11anything:open", listener);
  },
  focus() {
    return ipcRenderer.invoke("11anything:open:focus");
  }
});
`;

    if (!nextSource.includes('contextBridge.exposeInMainWorld("elevenAnything"')) {
      return {
        kind: "insertion-point-missing",
        reason: "failed to append the elevenAnything preload bridge"
      };
    }

    return { kind: "updated", value: nextSource };
  });

  notes.push(
    mainResult === "already-present"
      ? "Electron shortcut wiring already present in electron/main.ts."
      : "Electron shortcut wiring added to electron/main.ts."
  );
  notes.push(
    preloadResult === "already-present"
      ? "Electron preload bridge already present in electron/preload.ts."
      : "Electron preload bridge added to electron/preload.ts."
  );
}

export async function scaffold11anything(cwd: string): Promise<ScaffoldResult> {
  const packageJsonPath = path.join(cwd, "package.json");
  const pkg = await readJson<PackageJsonShape>(packageJsonPath);
  const host = detectHost(pkg);
  const notes: string[] = [];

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
  cwd: string,
  {
    components,
    installer = "elevenlabs",
    dryRun = false,
    execute = runCommand
  }: {
    components: readonly string[];
    installer?: ElevenLabsUiInstaller;
    dryRun?: boolean;
    execute?: (command: string, cwd: string) => Promise<void>;
  }
): Promise<InstallResult> {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await exists(packageJsonPath))) {
    throw new Error(
      "Could not find package.json in the target directory for component installation."
    );
  }

  const pkg = await readJson<PackageJsonShape>(packageJsonPath);
  const host = detectHostIfSupported(pkg);
  const plan = createElevenLabsUiInstallPlan({ components, installer });
  if (!dryRun) {
    for (const command of plan.commands) {
      await execute(command, cwd);
    }
  }

  let integrationFiles: string[] = [];
  let notes: string[] = [];
  if (host) {
    const integrationPlan = await planElevenLabsUiIntegrations(cwd, {
      host,
      components: plan.components
    });

    integrationFiles = integrationPlan.files.map((file) => file.relativePath);
    notes = integrationPlan.notes;

    if (!dryRun) {
      for (const file of integrationPlan.files) {
        await ensureFile(file.absolutePath, file.content);
      }
    }
  }

  return {
    installer: plan.installer,
    host,
    components: plan.components.map((component) => component.slug),
    commands: plan.commands,
    integrationFiles,
    notes
  };
}

function readFlag(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function withoutFlags(args: readonly string[]): string[] {
  const values = new Set(["--cwd", "--installer"]);
  const filtered: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (!value) {
      continue;
    }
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

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const cwd = path.resolve(readFlag(argv, "--cwd") ?? process.cwd());
  const installer = (readFlag(argv, "--installer") ?? "elevenlabs") as ElevenLabsUiInstaller;
  const dryRun = argv.includes("--dry-run");
  const command = withoutFlags(argv);

  if (command[0] === "components" && command[1] === "add") {
    const result = await installElevenLabsUiComponents(cwd, {
      components: command.slice(2),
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
    for (const file of result.integrationFiles) {
      console.log(`- scaffold ${file}`);
    }
    for (const note of result.notes) {
      console.log(`- note: ${note}`);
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
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
