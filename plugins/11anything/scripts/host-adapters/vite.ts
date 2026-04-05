import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DoctorCheck } from "../scaffold-diagnostics.ts";
import { exists } from "./shared.ts";
import type { HostAdapter, ScaffoldAdapterContext } from "./types.ts";

export function reactRootFiles(): {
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

function componentCandidates(cwd: string): string[] {
  return [path.join(cwd, "src/components/ui"), path.join(cwd, "components/ui")];
}

async function diagnoseRoot(cwd: string, hostLabel: string): Promise<DoctorCheck> {
  const relativePath = "src/main.tsx";
  const absolutePath = path.join(cwd, relativePath);

  if (!(await exists(absolutePath))) {
    return {
      id: "vite-root",
      status: "fail",
      summary: `Could not find ${relativePath}.`,
      fix: `Add ${relativePath} with a React entrypoint for the ${hostLabel} host.`
    };
  }

  const fileContents = await readFile(absolutePath, "utf8");
  if (!fileContents.includes("<App />")) {
    return {
      id: "vite-root",
      status: "fail",
      summary: `Could not find a safe insertion point in ${relativePath}.`,
      fix: `Render a literal <App /> mount in ${relativePath}.`
    };
  }

  return {
    id: "vite-root",
    status: "pass",
    summary: `Found ${relativePath} with a safe <App /> mount.`
  };
}

async function diagnoseComponentDirectory(cwd: string): Promise<DoctorCheck> {
  for (const candidate of componentCandidates(cwd)) {
    if (await exists(candidate)) {
      return {
        id: "component-dir",
        status: "pass",
        summary: `Detected a supported component directory at ${path.relative(cwd, candidate)}.`
      };
    }
  }

  return {
    id: "component-dir",
    status: "fail",
    summary: "Could not detect a supported ElevenLabs UI component directory.",
    fix: `Create one of these directories before adding starters: ${componentCandidates(cwd)
      .map((candidate) => path.relative(cwd, candidate))
      .join(", ")}.`
  };
}

async function scaffoldViteRoot(
  context: ScaffoldAdapterContext,
  hostLabel: "Vite" | "Electron"
): Promise<void> {
  const { cwd, pkg, notes, mutations, helpers } = context;
  helpers.addDependency(pkg, "dependencies", "@11anything/core");
  helpers.addDependency(pkg, "dependencies", "@11anything/react");

  const files = reactRootFiles();
  const voiceRoot = path.join(cwd, "src/11anything");
  const mainPath = path.join(cwd, "src/main.tsx");

  if (!(await helpers.exists(mainPath))) {
    throw new Error(`Could not find src/main.tsx for the ${hostLabel} host.`);
  }

  await helpers.ensureFile(path.join(voiceRoot, "actions.ts"), files.actions);
  await helpers.ensureFile(path.join(voiceRoot, "config.ts"), files.config);
  await helpers.ensureFile(path.join(voiceRoot, "mount.tsx"), files.mount);
  await helpers.ensureFile(path.join(voiceRoot, "root.tsx"), files.root);

  const mainResult = await helpers.updateText(mainPath, (source) => {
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
  mutations.push(
    helpers.mutationSummary(
      "vite-root",
      mainResult === "already-present" ? "already-present" : "applied",
      "Applied Vite React root wiring.",
      "Vite React root wiring was already present."
    )
  );
}

export async function scaffoldViteRenderer(
  context: ScaffoldAdapterContext,
  hostLabel: "Vite" | "Electron"
): Promise<void> {
  await scaffoldViteRoot(context, hostLabel);
}

export const viteHostAdapter: HostAdapter = {
  host: "vite-react",
  async diagnose(cwd) {
    return [
      { id: "next-layout", status: "skip", summary: "Skipped Next.js layout checks for the detected Vite host." },
      await diagnoseRoot(cwd, "Vite React"),
      { id: "electron-main", status: "skip", summary: "Skipped Electron main checks for the detected Vite host." },
      { id: "electron-preload", status: "skip", summary: "Skipped Electron preload checks for the detected Vite host." },
      await diagnoseComponentDirectory(cwd)
    ];
  },
  async scaffold(context) {
    await scaffoldViteRoot(context, "Vite");
  }
};
