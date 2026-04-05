import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DoctorCheck } from "../scaffold-diagnostics.ts";
import { exists } from "./shared.ts";
import type { HostAdapter, ScaffoldAdapterContext } from "./types.ts";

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
import { VoiceMount } from "./mount";

export function AppVoiceProvider({ children }: { children: ReactNode }) {
  return (
    <VoiceProvider actions={voiceActions} config={voiceConfig}>
      <VoiceMount />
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
`
  };
}

async function detectAppRoot(cwd: string): Promise<"" | "src"> {
  return (await exists(path.join(cwd, "src/app"))) ? "src" : "";
}

function componentCandidates(cwd: string): string[] {
  return [path.join(cwd, "components/ui"), path.join(cwd, "src/components/ui")];
}

function fail(summary: string, fix: string): DoctorCheck {
  return { id: "next-layout", status: "fail", summary, fix };
}

function componentCheck(directory: string | null | undefined, cwd: string): DoctorCheck {
  if (directory) {
    return {
      id: "component-dir",
      status: "pass",
      summary: `Detected a supported component directory at ${path.relative(cwd, directory)}.`
    };
  }

  const expected = componentCandidates(cwd).map((candidate) => path.relative(cwd, candidate));
  return {
    id: "component-dir",
    status: "fail",
    summary: "Could not detect a supported ElevenLabs UI component directory.",
    fix: `Create one of these directories before adding starters: ${expected.join(", ")}.`
  };
}

async function diagnoseLayout(cwd: string): Promise<DoctorCheck> {
  const appRoot = await detectAppRoot(cwd);
  const relativePath = path.posix.join(appRoot, "app/layout.tsx").replace(/^\//, "");
  const absolutePath = path.join(cwd, relativePath);

  if (!(await exists(absolutePath))) {
    return fail(
      `Could not find ${relativePath}.`,
      `Add ${relativePath} for a supported Next App Router app.`
    );
  }

  const source = await readFile(absolutePath, "utf8");
  if (!source.includes("{children}")) {
    return fail(
      `Could not find a safe insertion point in ${relativePath}.`,
      `Expose a literal {children} placeholder in ${relativePath}.`
    );
  }

  return {
    id: "next-layout",
    status: "pass",
    summary: `Found ${relativePath} with a safe {children} insertion point.`
  };
}

export const nextHostAdapter: HostAdapter = {
  host: "next",
  async diagnose(cwd) {
    const directory = (
      await Promise.all(
        componentCandidates(cwd).map(async (candidate) =>
          (await exists(candidate)) ? candidate : null
        )
      )
    ).find((candidate): candidate is string => Boolean(candidate));

    return [
      await diagnoseLayout(cwd),
      { id: "vite-root", status: "skip", summary: "Skipped Vite root checks for the detected Next.js host." },
      { id: "electron-main", status: "skip", summary: "Skipped Electron main checks for the detected Next.js host." },
      { id: "electron-preload", status: "skip", summary: "Skipped Electron preload checks for the detected Next.js host." },
      componentCheck(directory, cwd)
    ];
  },
  async scaffold({ cwd, pkg, notes, mutations, helpers }: ScaffoldAdapterContext) {
    helpers.addDependency(pkg, "dependencies", "@11anything/core");
    helpers.addDependency(pkg, "dependencies", "@11anything/react");

    const appRoot = await detectAppRoot(cwd);
    const layoutPath = path.join(cwd, appRoot, "app/layout.tsx");
    if (!(await helpers.exists(layoutPath))) {
      throw new Error("Could not find app/layout.tsx for the Next.js host.");
    }

    const voiceRoot = path.join(cwd, appRoot, "app/11anything");
    const files = nextFiles();

    await helpers.ensureFile(path.join(voiceRoot, "actions.ts"), files.actions);
    await helpers.ensureFile(path.join(voiceRoot, "config.ts"), files.config);
    await helpers.ensureFile(path.join(voiceRoot, "mount.tsx"), files.mount);
    await helpers.ensureFile(path.join(voiceRoot, "provider.tsx"), files.provider);
    await helpers.ensureFile(
      path.join(cwd, appRoot, "app/api/elevenlabs/signed-url/route.ts"),
      files.route
    );

    const layoutResult = await helpers.updateText(layoutPath, (source) => {
      if (
        source.includes('import { AppVoiceProvider } from "./11anything/provider";') &&
        source.includes("<AppVoiceProvider>{children}</AppVoiceProvider>")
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
        "<AppVoiceProvider>{children}</AppVoiceProvider>"
      );

      if (!nextSource.includes("<AppVoiceProvider>{children}</AppVoiceProvider>")) {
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
    mutations.push(
      helpers.mutationSummary(
        "next-layout",
        layoutResult === "already-present" ? "already-present" : "applied",
        "Applied Next.js provider wiring.",
        "Next.js provider wiring was already present."
      )
    );
  }
};
