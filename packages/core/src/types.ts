export type ConnectionStatus = "disconnected" | "connecting" | "connected";
export type PermissionState = "unknown" | "granted" | "denied";
export type VoiceMode = "idle" | "listening" | "processing" | "speaking";
export type VoiceSource = "palette" | "widget" | "agent" | "text";

export interface VoiceMessage {
  id: string;
  source: "user" | "agent" | "system";
  text: string;
  final?: boolean;
  timestamp: number;
}

export interface VoiceActionMatch<TParams = unknown> {
  score: number;
  params?: TParams;
}

export interface VoiceActionContext {
  input: string;
  source: VoiceSource;
  controller: VoiceController;
  adapter?: ElevenLabsAdapter;
}

export interface VoiceAction<TParams = unknown, TResult = unknown> {
  id: string;
  title: string;
  description: string;
  keywords?: string[];
  examples?: string[];
  requiresConfirmation?: boolean;
  match?: (input: string) => number | VoiceActionMatch<TParams> | null | undefined;
  execute: (
    context: VoiceActionContext,
    params: TParams
  ) => Promise<TResult> | TResult;
}

export interface ResolvedVoiceAction<TParams = unknown> {
  action: VoiceAction<TParams>;
  score: number;
  params?: TParams;
}

export interface PendingVoiceAction {
  actionId: string;
  input: string;
  params?: unknown;
  source: VoiceSource;
}

export type VoiceExecutionStatus =
  | "executed"
  | "pending-confirmation"
  | "delegated"
  | "not-found"
  | "failed"
  | "skipped";

export interface VoiceExecutionResult {
  status: VoiceExecutionStatus;
  source: "local" | "agent" | "none";
  input: string;
  actionId?: string;
  result?: unknown;
  error?: string;
}

export interface VoiceControllerState {
  paletteOpen: boolean;
  widgetOpen: boolean;
  transcript: string;
  status: ConnectionStatus;
  mode: VoiceMode;
  permission: PermissionState;
  isMuted: boolean;
  messages: VoiceMessage[];
  pendingConfirmation: PendingVoiceAction | null;
  lastExecution: VoiceExecutionResult | null;
  error: string | null;
  fallbackToText: boolean;
}

export type VoiceControllerListener = (state: VoiceControllerState) => void;

export interface ElevenLabsStartSessionOptions {
  agentId?: string;
  signedUrl?: string;
  conversationToken?: string;
  userId?: string;
  textOnly?: boolean;
  connectionType?: "webrtc" | "websocket";
  serverLocation?: "us" | "eu-residency" | "in-residency" | "global";
}

export type ElevenLabsClientTool = (
  parameters: Record<string, unknown>
) => string | number | void | Promise<string | number | void>;

export interface ElevenLabsAdapterContext {
  controller: VoiceController;
  registry: VoiceActionRegistry;
}

export interface ElevenLabsAdapterConfig extends ElevenLabsStartSessionOptions {
  textOnlyFallback?: boolean;
  clientTools?: Record<string, ElevenLabsClientTool>;
  delegateIntent?: (
    input: string,
    context: VoiceActionContext
  ) => Promise<unknown> | unknown;
  localToolName?: string;
}

export interface ElevenLabsAdapter {
  kind: "elevenlabs";
  config: ElevenLabsAdapterConfig;
  getSessionOptions: (
    overrides?: Partial<ElevenLabsStartSessionOptions> & {
      forceTextOnly?: boolean;
    }
  ) => ElevenLabsStartSessionOptions;
  createClientTools: (
    context: ElevenLabsAdapterContext
  ) => Record<string, ElevenLabsClientTool>;
  delegateIntent?: (
    input: string,
    context: VoiceActionContext
  ) => Promise<unknown>;
}

export interface VoiceActionRegistry {
  register(action: VoiceAction): () => void;
  unregister(actionId: string): void;
  get(actionId: string): VoiceAction | undefined;
  list(): VoiceAction[];
  resolve(input: string, options?: { limit?: number }): ResolvedVoiceAction[];
}

export interface VoiceControllerConfig {
  registry?: VoiceActionRegistry;
  actions?: VoiceAction[];
  adapter?: ElevenLabsAdapter;
  matchThreshold?: number;
}

export interface VoiceController {
  registry: VoiceActionRegistry;
  adapter?: ElevenLabsAdapter;
  getState(): VoiceControllerState;
  subscribe(listener: VoiceControllerListener): () => void;
  openPalette(): void;
  closePalette(): void;
  togglePalette(): void;
  openWidget(): void;
  closeWidget(): void;
  toggleWidget(): void;
  setTranscript(value: string): void;
  setPermission(permission: PermissionState): void;
  setMode(mode: VoiceMode): void;
  setStatus(status: ConnectionStatus): void;
  setMuted(isMuted: boolean): void;
  setFallbackToText(enabled: boolean): void;
  setError(error: string | null): void;
  addMessage(message: Omit<VoiceMessage, "timestamp"> & { timestamp?: number }): void;
  clearMessages(): void;
  registerAction(action: VoiceAction): () => void;
  executeIntent(
    input: string,
    options?: { source?: VoiceSource; confirmed?: boolean }
  ): Promise<VoiceExecutionResult>;
  executeAction(
    actionId: string,
    options?: {
      input?: string;
      params?: unknown;
      source?: VoiceSource;
      confirmed?: boolean;
    }
  ): Promise<VoiceExecutionResult>;
  confirmPendingAction(): Promise<VoiceExecutionResult | null>;
  cancelPendingAction(): void;
}
