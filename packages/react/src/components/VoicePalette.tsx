"use client";

import { useDeferredValue, useEffect, useMemo, useRef } from "react";
import { useVoiceController, useVoiceControllerState } from "../context";

export interface VoicePaletteProps {
  title?: string;
  maxActions?: number;
}

export function VoicePalette({
  title = "11anything",
  maxActions = 6
}: VoicePaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const runtime = useVoiceController();
  const state = useVoiceControllerState();
  const deferredQuery = useDeferredValue(state.transcript);

  const actions = useMemo(() => {
    if (!deferredQuery.trim()) {
      return runtime.controller
        .registry
        .list()
        .slice(0, maxActions)
        .map((action) => ({ action, score: 0 }));
    }

    return runtime.controller.registry.resolve(deferredQuery, {
      limit: maxActions
    });
  }, [deferredQuery, maxActions, runtime.controller.registry]);

  useEffect(() => {
    if (state.paletteOpen) {
      inputRef.current?.focus();
    }
  }, [state.paletteOpen]);

  if (!state.paletteOpen) {
    return null;
  }

  const submit = async (): Promise<void> => {
    const input = state.transcript.trim();
    if (!input) {
      return;
    }

    const result = await runtime.controller.executeIntent(input, {
      source: "palette"
    });

    if (result.status === "not-found") {
      await runtime.sendTextMessage(input);
    }
  };

  return (
    <div className="anything-voice__overlay" role="presentation">
      <section
        aria-label={title}
        aria-modal="true"
        className="anything-voice__palette"
        role="dialog"
      >
        <header className="anything-voice__header">
          <div>
            <h2 className="anything-voice__title">{title}</h2>
            <p className="anything-voice__subtitle">
              Voice commands, ranked actions, and agent fallback.
            </p>
          </div>
          <button
            className="anything-voice__ghost-button"
            onClick={() => runtime.controller.closePalette()}
            type="button"
          >
            Close
          </button>
        </header>

        <form
          className="anything-voice__search"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <input
            aria-label="Voice command input"
            className="anything-voice__input"
            onChange={(event) =>
              runtime.controller.setTranscript(event.target.value)
            }
            placeholder={`Try “Open settings” or press ${runtime.shortcutLabel}`}
            ref={inputRef}
            value={state.transcript}
          />
          <button className="anything-voice__button" type="submit">
            Run
          </button>
          <button
            className="anything-voice__button anything-voice__button--secondary"
            onClick={() => {
              if (state.status === "connected") {
                void runtime.endSession();
                return;
              }
              void runtime.startVoiceSession();
            }}
            type="button"
          >
            {state.status === "connected" ? "End voice" : "Push to talk"}
          </button>
        </form>

        {runtime.textOnlyActive ? (
          <p className="anything-voice__status">Text fallback active.</p>
        ) : null}

        {state.pendingConfirmation ? (
          <div className="anything-voice__callout">
            <span>
              Confirm <strong>{state.pendingConfirmation.actionId}</strong>?
            </span>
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

        {state.error ? (
          <p className="anything-voice__error" role="alert">
            {state.error}
          </p>
        ) : null}

        <ul className="anything-voice__action-list">
          {actions.map(({ action }) => (
            <li key={action.id}>
              <button
                className="anything-voice__action"
                onClick={() =>
                  void runtime.controller.executeAction(action.id, {
                    input: state.transcript || action.title,
                    source: "palette"
                  })
                }
                type="button"
              >
                <span className="anything-voice__action-title">
                  {action.title}
                </span>
                <span className="anything-voice__action-description">
                  {action.description}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

