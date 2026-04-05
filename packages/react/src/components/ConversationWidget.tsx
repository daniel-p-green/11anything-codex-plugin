"use client";

import { useState } from "react";
import { useVoiceController, useVoiceControllerState } from "../context";

export interface ConversationWidgetProps {
  title?: string;
  defaultMode?: "text" | "voice";
}

export function ConversationWidget({
  title = "Voice Assistant",
  defaultMode = "text"
}: ConversationWidgetProps) {
  const runtime = useVoiceController();
  const state = useVoiceControllerState();
  const [draft, setDraft] = useState("");
  const [inputMode, setInputMode] = useState<"text" | "voice">(defaultMode);

  const submit = async (): Promise<void> => {
    const input = draft.trim();
    if (!input) {
      return;
    }

    const result = await runtime.controller.executeIntent(input, {
      source: "widget"
    });
    if (result.status === "not-found") {
      await runtime.sendTextMessage(input);
    }
    setDraft("");
  };

  return (
    <section className="anything-voice__widget">
      <header className="anything-voice__header">
        <div>
          <h2 className="anything-voice__title">{title}</h2>
          <p className="anything-voice__subtitle">
            Use voice or text. Local actions run first.
          </p>
        </div>
        <div className="anything-voice__inline-actions">
          <button
            aria-pressed={inputMode === "text"}
            className="anything-voice__ghost-button"
            onClick={() => setInputMode("text")}
            type="button"
          >
            Text
          </button>
          <button
            aria-pressed={inputMode === "voice"}
            className="anything-voice__ghost-button"
            onClick={() => setInputMode("voice")}
            type="button"
          >
            Voice
          </button>
        </div>
      </header>

      <div className="anything-voice__messages">
        {state.messages.length === 0 ? (
          <p className="anything-voice__status">
            No messages yet. Try a local action or send a note to the agent.
          </p>
        ) : (
          state.messages.map((message) => (
            <article
              className={`anything-voice__message anything-voice__message--${message.source}`}
              key={message.id}
            >
              <span className="anything-voice__message-source">
                {message.source}
              </span>
              <p>{message.text}</p>
            </article>
          ))
        )}
      </div>

      {state.pendingConfirmation ? (
        <div className="anything-voice__callout">
          <span>Pending confirmation for {state.pendingConfirmation.actionId}</span>
          <div className="anything-voice__inline-actions">
            <button
              className="anything-voice__button"
              onClick={() => void runtime.controller.confirmPendingAction()}
              type="button"
            >
              Confirm
            </button>
            <button
              className="anything-voice__ghost-button"
              onClick={() => runtime.controller.cancelPendingAction()}
              type="button"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {inputMode === "text" ? (
        <form
          className="anything-voice__composer"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <input
            aria-label="Message the agent"
            className="anything-voice__input"
            onChange={(event) => {
              setDraft(event.target.value);
              runtime.notifyTyping();
            }}
            placeholder="Type a command or ask the agent"
            value={draft}
          />
          <button className="anything-voice__button" type="submit">
            Send
          </button>
        </form>
      ) : (
        <div className="anything-voice__voice-panel">
          <button
            className="anything-voice__button"
            onClick={() => {
              if (state.status === "connected") {
                void runtime.endSession();
                return;
              }
              void runtime.startVoiceSession();
            }}
            type="button"
          >
            {state.status === "connected" ? "End session" : "Start voice"}
          </button>
          <p className="anything-voice__status">
            {runtime.textOnlyActive
              ? "Text fallback is active."
              : "Voice sessions connect through ElevenLabs."}
          </p>
        </div>
      )}
    </section>
  );
}
