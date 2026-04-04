import { createActionRegistry } from "./action-registry";
import type {
  VoiceAction,
  VoiceController,
  VoiceControllerConfig,
  VoiceControllerListener,
  VoiceControllerState,
  VoiceExecutionResult,
  VoiceMessage,
  VoiceSource
} from "./types";

function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function initialState(): VoiceControllerState {
  return {
    paletteOpen: false,
    widgetOpen: false,
    transcript: "",
    status: "disconnected",
    mode: "idle",
    permission: "unknown",
    isMuted: false,
    messages: [],
    pendingConfirmation: null,
    lastExecution: null,
    error: null,
    fallbackToText: false
  };
}

export function createVoiceController(config: VoiceControllerConfig = {}): VoiceController {
  const registry = config.registry ?? createActionRegistry(config.actions ?? []);
  const matchThreshold = config.matchThreshold ?? 18;
  const listeners = new Set<VoiceControllerListener>();
  let state = initialState();

  const emit = (): void => {
    for (const listener of listeners) {
      listener(state);
    }
  };

  const setState = (partial: Partial<VoiceControllerState>): void => {
    state = { ...state, ...partial };
    emit();
  };

  const controller: VoiceController = {
    registry,
    adapter: config.adapter,
    getState() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openPalette() {
      setState({ paletteOpen: true });
    },
    closePalette() {
      setState({ paletteOpen: false });
    },
    togglePalette() {
      setState({ paletteOpen: !state.paletteOpen });
    },
    openWidget() {
      setState({ widgetOpen: true });
    },
    closeWidget() {
      setState({ widgetOpen: false });
    },
    toggleWidget() {
      setState({ widgetOpen: !state.widgetOpen });
    },
    setTranscript(value) {
      setState({ transcript: value });
    },
    setPermission(permission) {
      setState({ permission });
    },
    setMode(mode) {
      setState({ mode });
    },
    setStatus(status) {
      setState({ status });
    },
    setMuted(isMuted) {
      setState({ isMuted });
    },
    setFallbackToText(enabled) {
      setState({ fallbackToText: enabled });
    },
    setError(error) {
      setState({ error });
    },
    addMessage(message) {
      const nextMessage: VoiceMessage = {
        timestamp: message.timestamp ?? Date.now(),
        ...message
      };

      setState({
        messages: [...state.messages, nextMessage]
      });
    },
    clearMessages() {
      setState({ messages: [] });
    },
    registerAction(action: VoiceAction) {
      return registry.register(action);
    },
    async executeIntent(input, options = {}) {
      const normalizedInput = input.trim();
      const source = options.source ?? "palette";

      if (!normalizedInput) {
        const skipped: VoiceExecutionResult = {
          status: "skipped",
          source: "none",
          input
        };
        setState({ lastExecution: skipped });
        return skipped;
      }

      const match = registry.resolve(normalizedInput, { limit: 1 })[0];
      if (match && match.score >= matchThreshold) {
        return controller.executeAction(match.action.id, {
          input: normalizedInput,
          params: match.params,
          source,
          confirmed: options.confirmed
        });
      }

      if (controller.adapter?.delegateIntent) {
        setState({ mode: "processing", error: null });
        try {
          const result = await controller.adapter.delegateIntent(normalizedInput, {
            input: normalizedInput,
            source,
            controller,
            adapter: controller.adapter
          });
          const delegated: VoiceExecutionResult = {
            status: "delegated",
            source: "agent",
            input: normalizedInput,
            result
          };
          setState({
            mode: "idle",
            lastExecution: delegated,
            transcript: ""
          });
          return delegated;
        } catch (error) {
          const failed: VoiceExecutionResult = {
            status: "failed",
            source: "agent",
            input: normalizedInput,
            error: getErrorMessage(error)
          };
          setState({
            mode: "idle",
            error: failed.error ?? null,
            lastExecution: failed
          });
          return failed;
        }
      }

      const notFound: VoiceExecutionResult = {
        status: "not-found",
        source: "none",
        input: normalizedInput
      };
      setState({
        mode: "idle",
        lastExecution: notFound
      });
      return notFound;
    },
    async executeAction(actionId, options = {}) {
      const action = registry.get(actionId);
      const source = options.source ?? "palette";
      const input = options.input ?? actionId;

      if (!action) {
        const notFound: VoiceExecutionResult = {
          status: "not-found",
          source: "none",
          input,
          actionId
        };
        setState({ lastExecution: notFound });
        return notFound;
      }

      if (action.requiresConfirmation && !options.confirmed) {
        const pending: VoiceExecutionResult = {
          status: "pending-confirmation",
          source: "local",
          input,
          actionId
        };
        setState({
          pendingConfirmation: {
            actionId,
            input,
            params: options.params,
            source
          },
          lastExecution: pending
        });
        return pending;
      }

      setState({
        pendingConfirmation: null,
        mode: "processing",
        error: null
      });

      try {
        const result = await action.execute(
          {
            input,
            source,
            controller,
            adapter: controller.adapter
          },
          options.params as never
        );

        const executed: VoiceExecutionResult = {
          status: "executed",
          source: "local",
          input,
          actionId,
          result
        };

        setState({
          mode: "idle",
          transcript: "",
          lastExecution: executed
        });
        return executed;
      } catch (error) {
        const failed: VoiceExecutionResult = {
          status: "failed",
          source: "local",
          input,
          actionId,
          error: getErrorMessage(error)
        };

        setState({
          mode: "idle",
          error: failed.error ?? null,
          lastExecution: failed
        });
        return failed;
      }
    },
    async confirmPendingAction() {
      if (!state.pendingConfirmation) {
        return null;
      }

      const pending = state.pendingConfirmation;
      return controller.executeAction(pending.actionId, {
        input: pending.input,
        params: pending.params,
        source: pending.source,
        confirmed: true
      });
    },
    cancelPendingAction() {
      setState({
        pendingConfirmation: null,
        lastExecution: {
          status: "skipped",
          source: "none",
          input: state.pendingConfirmation?.input ?? ""
        }
      });
    }
  };

  return controller;
}
