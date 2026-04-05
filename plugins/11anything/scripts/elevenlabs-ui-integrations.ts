import { stat } from "node:fs/promises";
import path from "node:path";
import type { ElevenLabsUiComponent } from "./elevenlabs-ui.ts";

export type SupportedHost = "next" | "vite-react" | "electron-react";

export interface IntegrationPlanFile {
  absolutePath: string;
  relativePath: string;
  content: string;
}

export interface IntegrationPlan {
  files: IntegrationPlanFile[];
  notes: string[];
}

function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

async function exists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function starterFileName(slug: string): string {
  return `${slug}-starter.tsx`;
}

function serverBackedComponents(selected: readonly string[]): {
  needsScribeToken: boolean;
  needsVoices: boolean;
} {
  const slugs = new Set(selected);
  return {
    needsScribeToken: slugs.has("speech-input"),
    needsVoices: slugs.has("voice-picker")
  };
}

function uiImportPath(componentImportBase: string, slug: string): string {
  return `${componentImportBase}/${slug}`;
}

function normalizeRelativeImport(value: string): string {
  const relativePath = toPosixPath(value);
  if (!relativePath || relativePath === ".") {
    return ".";
  }
  if (relativePath.startsWith(".")) {
    return relativePath;
  }
  return `./${relativePath}`;
}

function createStarterTemplate(
  slug: string,
  { componentImportBase }: { componentImportBase: string }
): string {
  switch (slug) {
    case "audio-player":
      return `"use client";

import {
  AudioPlayerButton,
  AudioPlayerDuration,
  AudioPlayerProgress,
  AudioPlayerProvider,
  AudioPlayerTime
} from "${uiImportPath(componentImportBase, "audio-player")}";

const track = {
  id: "starter-track",
  src: "/audio/sample.mp3",
  data: { title: "Sample Track" }
};

export function AudioPlayerStarter() {
  return (
    <AudioPlayerProvider>
      <div className="flex items-center gap-3 rounded-xl border p-4">
        <AudioPlayerButton item={track} />
        <AudioPlayerProgress className="flex-1" />
        <AudioPlayerTime />
        <span>/</span>
        <AudioPlayerDuration />
      </div>
    </AudioPlayerProvider>
  );
}
`;
    case "bar-visualizer":
      return `"use client";

import { BarVisualizer } from "${uiImportPath(componentImportBase, "bar-visualizer")}";

export function BarVisualizerStarter({
  mediaStream
}: {
  mediaStream?: MediaStream | null;
}) {
  return (
    <BarVisualizer
      barCount={15}
      centerAlign
      demo={!mediaStream}
      mediaStream={mediaStream ?? undefined}
      state={mediaStream ? "listening" : "speaking"}
    />
  );
}
`;
    case "conversation":
      return `"use client";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton
} from "${uiImportPath(componentImportBase, "conversation")}";

const messages = [
  { id: "1", content: "How can I help?" },
  { id: "2", content: "Start with a short summary." }
];

export function ConversationStarter() {
  return (
    <Conversation>
      <ConversationContent>
        {messages.length === 0 ? (
          <ConversationEmptyState description="Wire your own message state here." />
        ) : (
          messages.map((message) => <div key={message.id}>{message.content}</div>)
        )}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
  );
}
`;
    case "conversation-bar":
      return `"use client";

import { ConversationBar } from "${uiImportPath(componentImportBase, "conversation-bar")}";

export function ConversationBarStarter({
  agentId = "agent_demo"
}: {
  agentId?: string;
}) {
  return <ConversationBar agentId={agentId} className="max-w-2xl" />;
}
`;
    case "live-waveform":
      return `"use client";

import { LiveWaveform } from "${uiImportPath(componentImportBase, "live-waveform")}";

export function LiveWaveformStarter() {
  return <LiveWaveform active mode="scrolling" />;
}
`;
    case "matrix":
      return `"use client";

import { Matrix, wave } from "${uiImportPath(componentImportBase, "matrix")}";

export function MatrixStarter() {
  return <Matrix ariaLabel="Wave animation" cols={7} frames={wave} rows={7} />;
}
`;
    case "message":
      return `"use client";

import { Message, MessageAvatar, MessageContent } from "${uiImportPath(componentImportBase, "message")}";

export function MessageStarter() {
  return (
    <div className="space-y-3">
      <Message from="assistant">
        <MessageAvatar name="AI" src="/assistant-avatar.jpg" />
        <MessageContent>Hello from ElevenLabs UI.</MessageContent>
      </Message>
      <Message from="user">
        <MessageAvatar name="You" src="/user-avatar.jpg" />
        <MessageContent variant="contained">This is the paired user state.</MessageContent>
      </Message>
    </div>
  );
}
`;
    case "mic-selector":
      return `"use client";

import { MicSelector } from "${uiImportPath(componentImportBase, "mic-selector")}";

export function MicSelectorStarter() {
  return <MicSelector className="w-full max-w-md" />;
}
`;
    case "orb":
      return `"use client";

import { Orb } from "${uiImportPath(componentImportBase, "orb")}";

export function OrbStarter() {
  return <Orb className="h-80 w-full" />;
}
`;
    case "response":
      return `"use client";

import { Response } from "${uiImportPath(componentImportBase, "response")}";

export function ResponseStarter() {
  return (
    <Response>{\`# Starter Response

Use this component for streaming markdown from your agent.
\`}</Response>
  );
}
`;
    case "scrub-bar":
      return `"use client";

import { useState } from "react";
import {
  ScrubBarContainer,
  ScrubBarProgress,
  ScrubBarThumb,
  ScrubBarTimeLabel,
  ScrubBarTrack
} from "${uiImportPath(componentImportBase, "scrub-bar")}";

export function ScrubBarStarter() {
  const [value, setValue] = useState(12);

  return (
    <ScrubBarContainer duration={100} onScrub={setValue} value={value}>
      <ScrubBarTimeLabel time={value} />
      <ScrubBarTrack className="mx-2">
        <ScrubBarProgress />
        <ScrubBarThumb />
      </ScrubBarTrack>
      <ScrubBarTimeLabel time={100} />
    </ScrubBarContainer>
  );
}
`;
    case "shimmering-text":
      return `"use client";

import { ShimmeringText } from "${uiImportPath(componentImportBase, "shimmering-text")}";

export function ShimmeringTextStarter() {
  return <ShimmeringText className="text-3xl font-semibold" text="ElevenLabs UI" />;
}
`;
    case "speech-input":
      return `"use client";

import {
  SpeechInput,
  SpeechInputCancelButton,
  SpeechInputPreview,
  SpeechInputRecordButton
} from "${uiImportPath(componentImportBase, "speech-input")}";
import { getScribeToken } from "./client";

export function SpeechInputStarter() {
  return (
    <SpeechInput getToken={getScribeToken}>
      <SpeechInputRecordButton />
      <SpeechInputPreview placeholder="Start speaking..." />
      <SpeechInputCancelButton />
    </SpeechInput>
  );
}
`;
    case "transcript-viewer":
      return `"use client";

import {
  TranscriptViewerAudio,
  TranscriptViewerContainer,
  TranscriptViewerPlayPauseButton,
  TranscriptViewerScrubBar,
  TranscriptViewerWords
} from "${uiImportPath(componentImportBase, "transcript-viewer")}";

export function TranscriptViewerStarter({
  alignment,
  audioSrc
}: {
  alignment: unknown;
  audioSrc: string;
}) {
  return (
    <TranscriptViewerContainer alignment={alignment} audioSrc={audioSrc}>
      <TranscriptViewerAudio />
      <TranscriptViewerWords />
      <div className="flex items-center gap-3">
        <TranscriptViewerPlayPauseButton />
        <TranscriptViewerScrubBar />
      </div>
    </TranscriptViewerContainer>
  );
}
`;
    case "voice-button":
      return `"use client";

import { useState } from "react";
import { VoiceButton, type VoiceButtonState } from "${uiImportPath(componentImportBase, "voice-button")}";

export function VoiceButtonStarter() {
  const [state, setState] = useState<VoiceButtonState>("idle");

  return (
    <VoiceButton
      label="Press to speak"
      onPress={() =>
        setState((current) =>
          current === "idle" ? "recording" : current === "recording" ? "processing" : "idle"
        )
      }
      state={state}
      trailing="⌥Space"
    />
  );
}
`;
    case "voice-picker":
      return `"use client";

import { useEffect, useState } from "react";
import { VoicePicker } from "${uiImportPath(componentImportBase, "voice-picker")}";
import { fetchVoices } from "./client";

export function VoicePickerStarter() {
  const [voices, setVoices] = useState<unknown[]>([]);
  const [selectedVoice, setSelectedVoice] = useState("");

  useEffect(() => {
    void fetchVoices().then(setVoices);
  }, []);

  return (
    <VoicePicker
      onValueChange={setSelectedVoice}
      value={selectedVoice}
      voices={voices}
    />
  );
}
`;
    case "waveform":
      return `"use client";

import { StaticWaveform } from "${uiImportPath(componentImportBase, "waveform")}";

export function WaveformStarter() {
  return <StaticWaveform bars={48} height={96} seed={42} />;
}
`;
    default:
      throw new Error(`Missing starter template for "${slug}".`);
  }
}

function createClientHelper(needs: {
  needsScribeToken: boolean;
  needsVoices: boolean;
}): string {
  const lines = [
    "async function readJson(response: Response) {",
    "  if (!response.ok) {",
    "    throw new Error(`Request failed: ${response.status}`);",
    "  }",
    "  return response.json();",
    "}",
    ""
  ];

  if (needs.needsScribeToken) {
    lines.push(
      "export async function getScribeToken(): Promise<string> {",
      '  const response = await fetch("/api/elevenlabs/scribe-token", { method: "POST" });',
      "  const data = await readJson(response);",
      "  return data.token;",
      "}",
      ""
    );
  }

  if (needs.needsVoices) {
    lines.push(
      "export async function fetchVoices(): Promise<unknown[]> {",
      '  const response = await fetch("/api/elevenlabs/voices");',
      "  const data = await readJson(response);",
      "  return Array.isArray(data.voices) ? data.voices : [];",
      "}",
      ""
    );
  }

  return lines.join("\n");
}

function createReadme(host: SupportedHost, selected: readonly string[]): string {
  const needs = serverBackedComponents(selected);
  const backendNote =
    host === "next"
      ? "Generated Next.js route handlers under app/api/elevenlabs for components that need server-backed tokens or voice data."
      : "Add matching backend endpoints for any generated client helpers before mounting those starters in production.";

  return `# ElevenLabs UI Starters

Generated starter files:

${selected.map((slug) => `- \`${starterFileName(slug)}\``).join("\n")}

Host: \`${host}\`

${backendNote}

${needs.needsScribeToken ? "- `speech-input` starter expects `/api/elevenlabs/scribe-token`." : ""}
${needs.needsVoices ? "\n- `voice-picker` starter expects `/api/elevenlabs/voices`." : ""}
`;
}

function createScribeTokenRoute(): string {
  return `import { NextResponse } from "next/server";

export async function POST() {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing ELEVENLABS_API_KEY." },
      { status: 500 }
    );
  }

  const response = await fetch(
    "https://api.elevenlabs.io/v1/speech-to-text/get-realtime-token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": apiKey
      },
      body: JSON.stringify({
        model_id: "scribe_v2_realtime",
        ttl_secs: 300
      })
    }
  );

  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
`;
}

function createVoicesRoute(): string {
  return `import { NextResponse } from "next/server";

export async function GET() {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing ELEVENLABS_API_KEY." },
      { status: 500 }
    );
  }

  const response = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: {
      "xi-api-key": apiKey
    }
  });

  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
`;
}

export async function planElevenLabsUiIntegrations(
  cwd: string,
  {
    host,
    components
  }: {
    host: SupportedHost;
    components: readonly ElevenLabsUiComponent[];
  }
): Promise<IntegrationPlan> {
  const selected = components.map((component) => component.slug);
  const needs = serverBackedComponents(selected);
  const entries: IntegrationPlanFile[] = [];

  let appRoot = "";
  if (host === "next" && (await exists(path.join(cwd, "src/app")))) {
    appRoot = "src";
  }

  const starterRoot =
    host === "next"
      ? path.join(cwd, appRoot, "11anything/elevenlabs-ui")
      : path.join(cwd, "src/11anything/elevenlabs-ui");
  const componentDirectoryCandidates =
    host === "next"
      ? [path.join(cwd, "components/ui"), path.join(cwd, "src/components/ui")]
      : [path.join(cwd, "src/components/ui"), path.join(cwd, "components/ui")];

  const componentDirectory = (
    await Promise.all(
      componentDirectoryCandidates.map(async (candidate) =>
        (await exists(candidate)) ? candidate : null
      )
    )
  ).find((candidate): candidate is string => Boolean(candidate));

  if (!componentDirectory) {
    throw new Error(
      `Could not detect a supported ElevenLabs UI component directory. Expected one of: ${componentDirectoryCandidates
        .map((candidate) => toPosixPath(path.relative(cwd, candidate)))
        .join(", ")}.`
    );
  }

  const componentImportBase = normalizeRelativeImport(
    path.relative(starterRoot, componentDirectory)
  );

  for (const slug of selected) {
    entries.push({
      absolutePath: path.join(starterRoot, starterFileName(slug)),
      relativePath: toPosixPath(
        path.relative(cwd, path.join(starterRoot, starterFileName(slug)))
      ),
      content: createStarterTemplate(slug, { componentImportBase })
    });
  }

  if (needs.needsScribeToken || needs.needsVoices) {
    entries.push({
      absolutePath: path.join(starterRoot, "client.ts"),
      relativePath: toPosixPath(path.relative(cwd, path.join(starterRoot, "client.ts"))),
      content: createClientHelper(needs)
    });
  }

  entries.push({
    absolutePath: path.join(starterRoot, "README.md"),
    relativePath: toPosixPath(path.relative(cwd, path.join(starterRoot, "README.md"))),
    content: createReadme(host, selected)
  });

  if (host === "next" && needs.needsScribeToken) {
    const absolutePath = path.join(cwd, appRoot, "app/api/elevenlabs/scribe-token/route.ts");
    entries.push({
      absolutePath,
      relativePath: toPosixPath(path.relative(cwd, absolutePath)),
      content: createScribeTokenRoute()
    });
  }

  if (host === "next" && needs.needsVoices) {
    const absolutePath = path.join(cwd, appRoot, "app/api/elevenlabs/voices/route.ts");
    entries.push({
      absolutePath,
      relativePath: toPosixPath(path.relative(cwd, absolutePath)),
      content: createVoicesRoute()
    });
  }

  const notes = [
    `Generated ElevenLabs UI starters under ${toPosixPath(path.relative(cwd, starterRoot))}.`,
    `Detected component imports from ${toPosixPath(path.relative(cwd, componentDirectory))}.`
  ];

  if (host === "next" && (needs.needsScribeToken || needs.needsVoices)) {
    notes.push("Generated matching Next.js route handlers for server-backed starters.");
  }

  if (host !== "next" && (needs.needsScribeToken || needs.needsVoices)) {
    notes.push(
      "Generated client helpers that expect matching backend endpoints in your app."
    );
  }

  return { files: entries, notes };
}
