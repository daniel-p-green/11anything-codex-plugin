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
  if (shortcut === "Mod+K") {
    if (typeof navigator === "undefined") {
      return "Mod+K";
    }
    return /Mac|iPhone|iPad/i.test(navigator.platform) ? "Cmd+K" : "Ctrl+K";
  }

  return shortcut.replace("Meta", "Cmd").replace("Control", "Ctrl");
}

function isShortcutPressed(event: KeyboardEvent, shortcut: string): boolean {
  if (shortcut !== "Mod+K") {
    return false;
  }

  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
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

  const startTextSession = async (): Promise<void> => {
    onTextOnlyChange(true);
    await startConversation(adapter.getSessionOptions({ forceTextOnly: true }));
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
    await startConversation(adapter.getSessionOptions());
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
