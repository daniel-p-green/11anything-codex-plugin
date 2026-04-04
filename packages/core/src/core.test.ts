import {
  createActionRegistry,
  createElevenLabsAdapter,
  createVoiceController,
  type VoiceAction
} from "./index";

describe("@11anything/core", () => {
  it("ranks exact title matches ahead of loose keyword matches", () => {
    const registry = createActionRegistry([
      {
        id: "open-settings",
        title: "Open settings",
        description: "Open the settings screen",
        keywords: ["preferences"],
        execute: () => undefined
      },
      {
        id: "open-support",
        title: "Open support",
        description: "Open support chat",
        keywords: ["settings"],
        execute: () => undefined
      }
    ]);

    const [best] = registry.resolve("open settings");
    expect(best?.action.id).toBe("open-settings");
  });

  it("holds confirmation for destructive actions", async () => {
    const action = vi.fn();
    const controller = createVoiceController({
      actions: [
        {
          id: "delete-project",
          title: "Delete project",
          description: "Delete the current project",
          requiresConfirmation: true,
          execute: action
        }
      ]
    });

    const first = await controller.executeIntent("delete project");
    expect(first.status).toBe("pending-confirmation");
    expect(action).not.toHaveBeenCalled();

    const confirmed = await controller.confirmPendingAction();
    expect(confirmed?.status).toBe("executed");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("executes local actions and clears transcript state", async () => {
    const controller = createVoiceController({
      actions: [
        {
          id: "show-help",
          title: "Show help",
          description: "Open the help panel",
          execute: () => "help-opened"
        }
      ]
    });

    controller.setTranscript("show help");
    const result = await controller.executeIntent("show help");

    expect(result).toMatchObject({
      status: "executed",
      source: "local",
      actionId: "show-help",
      result: "help-opened"
    });
    expect(controller.getState().transcript).toBe("");
  });

  it("delegates unmatched intents through the adapter", async () => {
    const delegateIntent = vi.fn(async () => ({ delegated: true }));
    const controller = createVoiceController({
      adapter: createElevenLabsAdapter({
        agentId: "agent_demo",
        delegateIntent
      })
    });

    const result = await controller.executeIntent("do something fuzzy");
    expect(delegateIntent).toHaveBeenCalledWith(
      "do something fuzzy",
      expect.objectContaining({ input: "do something fuzzy" })
    );
    expect(result).toMatchObject({
      status: "delegated",
      source: "agent"
    });
  });

  it("switches ElevenLabs sessions to websocket when text fallback is forced", () => {
    const adapter = createElevenLabsAdapter({
      agentId: "agent_demo",
      textOnlyFallback: true
    });

    expect(adapter.getSessionOptions({ forceTextOnly: true })).toMatchObject({
      agentId: "agent_demo",
      textOnly: true,
      connectionType: "websocket"
    });
  });

  it("executes client tool requests against registered local actions", async () => {
    const action: VoiceAction = {
      id: "open-command-center",
      title: "Open command center",
      description: "Open the command center panel",
      execute: () => "opened"
    };

    const controller = createVoiceController({ actions: [action] });
    const adapter = createElevenLabsAdapter({ agentId: "agent_demo" });
    const tools = adapter.createClientTools({
      controller,
      registry: controller.registry
    });

    const result = await tools.runLocalAction({
      actionId: "open-command-center"
    });

    expect(result).toBe("opened");
  });
});
