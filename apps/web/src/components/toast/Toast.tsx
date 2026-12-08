import { useEffect, useSyncExternalStore } from 'react';

export interface ToastProps {
  message: string;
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

export function showToastMessage(message: string): void {
  busMessage = message;
  if (busTimer !== null) clearTimeout(busTimer);
  busTimer = setTimeout(() => {
    busMessage = '';
    busTimer = null;
    notify();
  }, 2000);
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

export function Toast({ message }: ToastProps) {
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
        </div>
      ) : null}
    </div>
  );
}
