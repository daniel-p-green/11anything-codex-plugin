"use client";

import {
  createActionRegistry,
  createElevenLabsAdapter,
  createVoiceController,
  type ConnectionStatus,
  type ElevenLabsAdapter,
  type ElevenLabsAdapterConfig,
  type VoiceAction,
  type VoiceController,
  type VoiceControllerState
} from "@11anything/core";
import {
  ConversationProvider,
  useConversation,
  useConversationControls
} from "@elevenlabs/react";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode
} from "react";

export interface VoiceProviderConfig extends ElevenLabsAdapterConfig {
  shortcut?: string;
  matchThreshold?: number;
  requestMicrophonePermission?: boolean;
  signedUrlEndpoint?: string;
}

export interface VoiceProviderProps {
  config: VoiceProviderConfig;
  actions?: VoiceAction[];
  children: ReactNode;
}

interface VoiceRuntimeValue {
  adapter: ElevenLabsAdapter;
  config: VoiceProviderConfig;
  controller: VoiceController;
  shortcutLabel: string;
  textOnlyActive: boolean;
  endSession: () => Promise<void>;
  notifyTyping: () => void;
  sendTextMessage: (message: string) => Promise<void>;
  startTextSession: () => Promise<void>;
  startVoiceSession: () => Promise<void>;
}

const VoiceContext = createContext<VoiceRuntimeValue | null>(null);

function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function formatShortcut(shortcut: string): string {
  return shortcut
    .split("+")
    .map((part) => {
      const normalized = normalizeShortcutToken(part);

      if (normalized === "mod") {
        return isApplePlatform() ? "Cmd" : "Ctrl";
      }
      if (normalized === "meta") {
        return "Cmd";
      }
      if (normalized === "control") {
        return "Ctrl";
      }
      if (normalized === "alt") {
        return "Alt";
      }
      if (normalized === "shift") {
        return "Shift";
      }
      if (normalized === "escape") {
        return "Esc";
      }

      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join("+");
}

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }

  return /Mac|iPhone|iPad/i.test(navigator.platform);
}

function normalizeShortcutToken(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "cmd" || normalized === "command") {
    return "meta";
  }
  if (normalized === "ctrl") {
    return "control";
  }
  if (normalized === "option") {
    return "alt";
  }
  if (normalized === "esc") {
    return "escape";
  }
  if (normalized === "spacebar") {
    return "space";
  }
  return normalized;
}

function normalizeEventKey(value: string): string {
  if (value === " ") {
    return "space";
  }
  return normalizeShortcutToken(value);
}

function isShortcutPressed(event: KeyboardEvent, shortcut: string): boolean {
  const parts = shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return false;
  }

  const modifiers = new Set(
    parts.slice(0, -1).map((part) => normalizeShortcutToken(part))
  );
  const key = normalizeShortcutToken(parts.at(-1) ?? "");
  const wantsMeta = modifiers.has("meta") || (modifiers.has("mod") && isApplePlatform());
  const wantsControl =
    modifiers.has("control") || (modifiers.has("mod") && !isApplePlatform());
  const wantsAlt = modifiers.has("alt");
  const wantsShift = modifiers.has("shift");

  if (
    event.metaKey !== wantsMeta ||
    event.ctrlKey !== wantsControl ||
    event.altKey !== wantsAlt ||
    event.shiftKey !== wantsShift
  ) {
    return false;
  }

  return normalizeEventKey(event.key) === key;
}

async function fetchSignedUrl(endpoint: string): Promise<string> {
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Failed to fetch ElevenLabs signed URL from ${endpoint}.`);
  }

  const payload = (await response.json()) as Record<string, unknown>;
  if (typeof payload.signedUrl === "string") {
    return payload.signedUrl;
  }
  if (typeof payload.signed_url === "string") {
    return payload.signed_url;
  }

  throw new Error("Signed URL response did not include signedUrl.");
}

function toVoiceMessage(message: unknown) {
  if (!message || typeof message !== "object") {
    return null;
  }

  const payload = message as Record<string, unknown>;
  const text =
    typeof payload.message === "string"
      ? payload.message
      : typeof payload.text === "string"
        ? payload.text
        : null;

  if (!text) {
    return null;
  }

  return {
    id: createId("message"),
    source:
      payload.source === "user"
        ? "user"
        : payload.source === "ai" || payload.source === "agent"
          ? "agent"
          : "system",
    text,
    final: typeof payload.isFinal === "boolean" ? payload.isFinal : true
  } as const;
}

export function VoiceProvider({
  config,
  actions = [],
  children
}: VoiceProviderProps) {
  const [textOnlyActive, setTextOnlyActive] = useState(Boolean(config.textOnly));
  const adapter = useMemo(
    () => createElevenLabsAdapter(config),
    [
      config.agentId,
      config.clientTools,
      config.connectionType,
      config.conversationToken,
      config.delegateIntent,
      config.localToolName,
      config.serverLocation,
      config.signedUrl,
      config.textOnly,
      config.textOnlyFallback,
      config.userId
    ]
  );
  const controller = useMemo(
    () =>
      createVoiceController({
        adapter,
        matchThreshold: config.matchThreshold,
        registry: createActionRegistry()
      }),
    [config.matchThreshold]
  );
  const providedActionsRef = useRef(new Map<string, VoiceAction>());
  const providedActionCleanupRef = useRef(new Map<string, () => void>());

  useEffect(() => {
    controller.adapter = adapter;
  }, [adapter, controller]);

  useEffect(() => {
    const previousActions = providedActionsRef.current;
    const cleanups = providedActionCleanupRef.current;
    const nextActions = new Map(actions.map((action) => [action.id, action]));

    for (const [actionId, cleanup] of cleanups) {
      if (!nextActions.has(actionId)) {
        cleanup();
        cleanups.delete(actionId);
      }
    }

    for (const action of actions) {
      const previousAction = previousActions.get(action.id);
      if (previousAction === action) {
        continue;
      }

      cleanups.get(action.id)?.();
      cleanups.set(action.id, controller.registerAction(action));
    }

    providedActionsRef.current = nextActions;

    return () => {
      for (const cleanup of cleanups.values()) {
        cleanup();
      }
      cleanups.clear();
      providedActionsRef.current = new Map();
    };
  }, [actions, controller]);

  useEffect(() => {
    controller.setFallbackToText(textOnlyActive);
  }, [controller, textOnlyActive]);

  const onGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const shortcut = config.shortcut ?? "Mod+K";
    if (isShortcutPressed(event, shortcut)) {
      event.preventDefault();
      controller.togglePalette();
    }

    if (event.key === "Escape") {
      controller.closePalette();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", onGlobalKeyDown);
    };
  }, [onGlobalKeyDown]);

  return (
    <ConversationProvider
      clientTools={adapter.createClientTools({
        controller,
        registry: controller.registry
      })}
      onConnect={() => controller.setStatus("connected")}
      onDisconnect={() => controller.setStatus("disconnected")}
      onError={(error) => controller.setError(getErrorMessage(error))}
      onMessage={(message) => {
        const nextMessage = toVoiceMessage(message);
        if (nextMessage) {
          controller.addMessage(nextMessage);
        }
      }}
      onModeChange={(payload) =>
        controller.setMode(
          payload.mode === "speaking" ? "speaking" : "listening"
        )
      }
      onStatusChange={(payload) =>
        controller.setStatus(payload.status as ConnectionStatus)
      }
      serverLocation={config.serverLocation}
      textOnly={textOnlyActive}
    >
      <VoiceBridge
        adapter={adapter}
        config={config}
        controller={controller}
        textOnlyActive={textOnlyActive}
        onTextOnlyChange={setTextOnlyActive}
      >
        {children}
      </VoiceBridge>
    </ConversationProvider>
  );
}

interface VoiceBridgeProps {
  adapter: ElevenLabsAdapter;
  config: VoiceProviderConfig;
  controller: VoiceController;
  textOnlyActive: boolean;
  onTextOnlyChange: (value: boolean) => void;
  children: ReactNode;
}

function VoiceBridge({
  adapter,
  config,
  controller,
  textOnlyActive,
  onTextOnlyChange,
  children
}: VoiceBridgeProps) {
  const conversation = useConversation();
  const { startSession, endSession } = useConversationControls();
  const startConversation = startSession as (options: unknown) => Promise<void>;
  const conversationRef = useRef(conversation);

  conversationRef.current = conversation;

  useEffect(() => {
    controller.setMuted(Boolean(conversation.isMuted));
  }, [controller, conversation.isMuted]);

  const resolveSessionOptions = async (overrides?: any) => {
    const sessionOptions = adapter.getSessionOptions(overrides);
    if (sessionOptions.signedUrl || !config.signedUrlEndpoint) {
      return sessionOptions;
    }

    return adapter.getSessionOptions({
      ...(overrides ?? {}),
      signedUrl: await fetchSignedUrl(config.signedUrlEndpoint)
    });
  };

  const startTextSession = async (): Promise<void> => {
    onTextOnlyChange(true);
    try {
      await startConversation(await resolveSessionOptions({ forceTextOnly: true }));
    } catch (error) {
      controller.setError(getErrorMessage(error));
      throw error;
    }
  };

  const startVoiceSession = async (): Promise<void> => {
    controller.setError(null);
    const shouldRequestPermission =
      config.requestMicrophonePermission !== false && !textOnlyActive;

    if (shouldRequestPermission && navigator.mediaDevices?.getUserMedia) {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        controller.setPermission("granted");
      } catch (error) {
        controller.setPermission("denied");
        if (config.textOnlyFallback) {
          await startTextSession();
          return;
        }
        controller.setError(getErrorMessage(error));
        throw error;
      }
    }

    onTextOnlyChange(false);
    try {
      await startConversation(await resolveSessionOptions());
    } catch (error) {
      controller.setError(getErrorMessage(error));
      throw error;
    }
  };

  const sendTextMessage = async (message: string): Promise<void> => {
    if (!message.trim()) {
      return;
    }

    if (controller.getState().status === "disconnected") {
      await startTextSession();
    }

    await conversationRef.current.sendUserMessage(message);
    controller.setTranscript("");
  };

  const notifyTyping = () => {
    conversationRef.current.sendUserActivity?.();
  };

  const value: VoiceRuntimeValue = {
    adapter,
    config,
    controller,
    shortcutLabel: formatShortcut(config.shortcut ?? "Mod+K"),
    textOnlyActive,
    endSession: async () => {
      await Promise.resolve(endSession());
    },
    notifyTyping,
    sendTextMessage,
    startTextSession,
    startVoiceSession
  };

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function useVoiceController(): VoiceRuntimeValue {
  const value = useContext(VoiceContext);
  if (!value) {
    throw new Error("useVoiceController must be used inside VoiceProvider.");
  }
  return value;
}

export function useVoiceControllerState(): VoiceControllerState {
  const { controller } = useVoiceController();
  return useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState
  );
}

export function useRegisterVoiceAction(action: VoiceAction): void {
  const { controller } = useVoiceController();
  useEffect(() => controller.registerAction(action), [action, controller]);
}
