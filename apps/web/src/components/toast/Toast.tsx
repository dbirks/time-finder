import { useEffect, useSyncExternalStore } from 'react';

import './toast.css';

/** Handoff README "Toasts": a toast shows for 1.8 s. */
export const TOAST_DURATION_MS = 1800;

/** Optional trailing action (round 10: "Cleared 3 zones · Undo"). */
export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastProps {
  message: string;
  /** Rendered as an underlined button after the message; the callback
   *  is expected to hide the toast itself. */
  action?: ToastAction | undefined;
}

let busMessage = '';
let busTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): string {
  return busMessage;
}

function getServerSnapshot(): string {
  return '';
}

export function showToastMessage(message: string, durationMs: number = TOAST_DURATION_MS): void {
  busMessage = message;
  if (busTimer !== null) clearTimeout(busTimer);
  busTimer = setTimeout(() => {
    busMessage = '';
    busTimer = null;
    notify();
  }, durationMs);
  notify();
}

export function clearToastMessage(): void {
  if (busTimer !== null) {
    clearTimeout(busTimer);
    busTimer = null;
  }
  if (busMessage !== '') {
    busMessage = '';
    notify();
  }
}

/**
 * The app toast (handoff README "Toasts"): centred pill, `hi` background,
 * `hiInk` 900 text; phone 240 px + safe area from the bottom (above the
 * dock), desktop 40 px. Rendered by the host app, which owns the message
 * state; {@link showToastMessage} is a module bus for callers without a
 * handle on that state.
 */
export function Toast({ message, action }: ToastProps) {
  const localMessage = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (message) {
      clearToastMessage();
    }
  }, [message]);

  const activeMessage = localMessage || message;

  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {activeMessage ? (
        <div className="tf-toast" data-testid="toast">
          {activeMessage}
          {action && !localMessage ? (
            <button
              type="button"
              className="tf-toast-action"
              data-testid="toast-action"
              onClick={() => {
                action.onAction();
              }}
            >
              {action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
