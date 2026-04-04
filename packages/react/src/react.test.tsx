// @vitest-environment jsdom

import userEvent from "@testing-library/user-event";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { VoicePalette } from "./components/VoicePalette";
import { ConversationWidget } from "./components/ConversationWidget";
import { VoiceProvider } from "./context";

const mockState = vi.hoisted(() => {
  const callbacks: Record<string, undefined | ((value: unknown) => void)> = {};
  return {
    callbacks,
    endSession: vi.fn(async () => {
      callbacks.onDisconnect?.(undefined);
      callbacks.onStatusChange?.("disconnected");
    }),
    sendUserActivity: vi.fn(),
    sendUserMessage: vi.fn(async (message: string) => {
      callbacks.onMessage?.({ source: "user", message });
      callbacks.onMessage?.({ source: "ai", message: `Agent heard: ${message}` });
    }),
    startSession: vi.fn(async () => {
      callbacks.onConnect?.(undefined);
      callbacks.onStatusChange?.("connected");
    })
  };
});

vi.mock("@elevenlabs/react", () => {
  return {
    ConversationProvider: ({
      children,
      ...callbacks
    }: Record<string, unknown> & { children: ReactNode }) => {
      mockState.callbacks.onConnect = callbacks.onConnect as
        | ((value: unknown) => void)
        | undefined;
      mockState.callbacks.onDisconnect = callbacks.onDisconnect as
        | ((value: unknown) => void)
        | undefined;
      mockState.callbacks.onError = callbacks.onError as
        | ((value: unknown) => void)
        | undefined;
      mockState.callbacks.onMessage = callbacks.onMessage as
        | ((value: unknown) => void)
        | undefined;
      mockState.callbacks.onModeChange = callbacks.onModeChange as
        | ((value: unknown) => void)
        | undefined;
      mockState.callbacks.onStatusChange = callbacks.onStatusChange as
        | ((value: unknown) => void)
        | undefined;
      return children;
    },
    useConversation: () => ({
      isMuted: false,
      sendUserActivity: mockState.sendUserActivity,
      sendUserMessage: mockState.sendUserMessage
    }),
    useConversationControls: () => ({
      endSession: mockState.endSession,
      startSession: mockState.startSession
    })
  };
});

function renderVoiceUi() {
  return render(
    <VoiceProvider
      actions={[
        {
          id: "open-settings",
          title: "Open settings",
          description: "Open the settings view",
          execute: () => "done"
        }
      ]}
      config={{ agentId: "agent_demo", textOnlyFallback: true }}
    >
      <VoicePalette />
      <ConversationWidget />
    </VoiceProvider>
  );
}

function createVoiceAction() {
  return {
    id: "open-settings",
    title: "Open settings",
    description: "Open the settings view",
    execute: () => "done"
  };
}

function createVoiceConfig() {
  return { agentId: "agent_demo", textOnlyFallback: true };
}

describe("@11anything/react", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({}))
      }
    });
  });

  it("opens and closes the palette with keyboard shortcuts", async () => {
    renderVoiceUi();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("dialog", { name: "11anything" })).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "11anything" })
      ).not.toBeInTheDocument();
    });
  });

  it("shows text fallback when microphone access is denied", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          throw new Error("permission denied");
        })
      }
    });

    renderVoiceUi();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    await userEvent.click(screen.getByRole("button", { name: "Push to talk" }));

    expect(await screen.findByText("Text fallback active.")).toBeVisible();
  });

  it("renders transcript messages in the conversation widget", async () => {
    renderVoiceUi();
    const input = screen.getByRole("textbox", { name: "Message the agent" });
    await userEvent.type(input, "hello there");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("hello there")).toBeVisible();
    expect(await screen.findByText("Agent heard: hello there")).toBeVisible();
  });

  it("preserves controller state across rerenders with fresh config and actions", async () => {
    const { rerender } = render(
      <VoiceProvider actions={[createVoiceAction()]} config={createVoiceConfig()}>
        <VoicePalette />
        <ConversationWidget />
      </VoiceProvider>
    );

    const input = screen.getByRole("textbox", { name: "Message the agent" });
    await userEvent.type(input, "hello there");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Agent heard: hello there")).toBeVisible();

    rerender(
      <VoiceProvider actions={[createVoiceAction()]} config={createVoiceConfig()}>
        <VoicePalette />
        <ConversationWidget />
      </VoiceProvider>
    );

    expect(screen.getByText("hello there")).toBeVisible();
    expect(screen.getByText("Agent heard: hello there")).toBeVisible();
  });

  it("switches widget modes without losing the local controls", async () => {
    renderVoiceUi();

    const voiceToggle = screen.getByRole("button", { name: "Voice" });
    const textToggle = screen.getByRole("button", { name: "Text" });

    await userEvent.click(voiceToggle);
    expect(voiceToggle).toHaveAttribute("aria-pressed", "true");
    expect(textToggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Start voice" })).toBeVisible();

    await userEvent.click(textToggle);
    expect(textToggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: "Message the agent" })).toBeVisible();
  });
});
