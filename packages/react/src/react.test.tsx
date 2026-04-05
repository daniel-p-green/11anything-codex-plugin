// @vitest-environment jsdom

import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

function renderWithConfig({
  actions = [
    {
      id: "open-settings",
      title: "Open settings",
      description: "Open the settings view",
      execute: () => "done"
    }
  ],
  config = { agentId: "agent_demo", textOnlyFallback: true },
  children = (
    <>
      <VoicePalette />
      <ConversationWidget />
    </>
  )
}: {
  actions?: Array<{
    id: string;
    title: string;
    description: string;
    requiresConfirmation?: boolean;
    execute: () => unknown;
  }>;
  config?: Record<string, unknown>;
  children?: ReactNode;
}) {
  return render(
    <VoiceProvider actions={actions} config={config}>
      {children}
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

function pressDefaultShortcut() {
  const usesMeta = /Mac|iPhone|iPad/i.test(navigator.platform);
  fireEvent.keyDown(window, {
    ctrlKey: !usesMeta,
    key: "k",
    metaKey: usesMeta
  });
}

describe("@11anything/react", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({}))
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens and closes the palette with keyboard shortcuts", async () => {
    renderVoiceUi();
    pressDefaultShortcut();
    expect(screen.getByRole("dialog", { name: "11anything" })).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "11anything" })
      ).not.toBeInTheDocument();
    });
  });

  it("opens the palette with custom shortcuts", async () => {
    renderWithConfig({
      config: {
        agentId: "agent_demo",
        shortcut: "Ctrl+Shift+J",
        textOnlyFallback: true
      },
      children: <VoicePalette />
    });

    fireEvent.keyDown(window, {
      ctrlKey: true,
      shiftKey: true,
      key: "j"
    });
    expect(screen.getByRole("dialog", { name: "11anything" })).toBeVisible();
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
    pressDefaultShortcut();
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

  it("lets widget users cancel a pending confirmation", async () => {
    renderWithConfig({
      actions: [
        {
          id: "delete-project",
          title: "Delete project",
          description: "Delete the current project",
          requiresConfirmation: true,
          execute: () => "deleted"
        }
      ],
      children: <ConversationWidget />
    });

    const input = screen.getByRole("textbox", { name: "Message the agent" });
    await userEvent.type(input, "delete project");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Pending confirmation for delete-project")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(
        screen.queryByText("Pending confirmation for delete-project")
      ).not.toBeInTheDocument();
    });
  });

  it("fetches a signed URL before starting sessions when configured", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        signed_url: "https://signed.example/session"
      })
    } as Response);

    renderWithConfig({
      config: {
        signedUrlEndpoint: "/api/elevenlabs/signed-url",
        textOnlyFallback: true
      },
      children: <ConversationWidget defaultMode="voice" />
    });

    await userEvent.click(screen.getByRole("button", { name: "Start voice" }));

    expect(fetch).toHaveBeenCalledWith("/api/elevenlabs/signed-url");
    expect(mockState.startSession).toHaveBeenCalledWith(
      expect.objectContaining({
        signedUrl: "https://signed.example/session"
      })
    );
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
