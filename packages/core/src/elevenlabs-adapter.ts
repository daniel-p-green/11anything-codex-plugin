import type {
  ElevenLabsAdapter,
  ElevenLabsAdapterConfig,
  ElevenLabsStartSessionOptions,
  VoiceActionContext
} from "./types";

function inferConnectionType(options: ElevenLabsStartSessionOptions): "webrtc" | "websocket" {
  if (options.connectionType) {
    return options.connectionType;
  }
  return options.textOnly ? "websocket" : "webrtc";
}

function coerceParams(parameters: Record<string, unknown>): Record<string, unknown> {
  const params = parameters.params;
  if (params && typeof params === "object" && !Array.isArray(params)) {
    return params as Record<string, unknown>;
  }
  return parameters;
}

export function createElevenLabsAdapter(
  config: ElevenLabsAdapterConfig
): ElevenLabsAdapter {
  return {
    kind: "elevenlabs",
    config,
    getSessionOptions(overrides = {}) {
      const textOnly =
        overrides.forceTextOnly ??
        overrides.textOnly ??
        config.textOnly ??
        false;

      const session: ElevenLabsStartSessionOptions = {
        agentId: overrides.agentId ?? config.agentId,
        signedUrl: overrides.signedUrl ?? config.signedUrl,
        conversationToken:
          overrides.conversationToken ?? config.conversationToken,
        userId: overrides.userId ?? config.userId,
        textOnly,
        serverLocation: overrides.serverLocation ?? config.serverLocation
      };

      session.connectionType = inferConnectionType({
        ...session,
        connectionType: overrides.connectionType ?? config.connectionType
      });

      return session;
    },
    createClientTools({ controller }) {
      const tools = { ...(config.clientTools ?? {}) };
      const localToolName = config.localToolName ?? "runLocalAction";

      if (!tools[localToolName]) {
        tools[localToolName] = async (parameters) => {
          const actionId =
            typeof parameters.actionId === "string" ? parameters.actionId : null;

          if (!actionId) {
            throw new Error("Missing actionId for local action tool.");
          }

          const input =
            typeof parameters.input === "string" ? parameters.input : actionId;
          const result = await controller.executeAction(actionId, {
            input,
            params: coerceParams(parameters),
            source: "agent",
            confirmed: true
          });

          if (result.status === "failed") {
            throw new Error(result.error ?? `Action ${actionId} failed.`);
          }

          if (
            typeof result.result === "string" ||
            typeof result.result === "number" ||
            typeof result.result === "undefined"
          ) {
            return result.result;
          }

          return JSON.stringify(result.result);
        };
      }

      return tools;
    },
    delegateIntent: config.delegateIntent
      ? async (input: string, context: VoiceActionContext) =>
          config.delegateIntent?.(input, context)
      : undefined
  };
}
