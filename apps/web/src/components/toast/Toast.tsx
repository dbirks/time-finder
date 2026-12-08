export interface ToastProps {
  message: string;
}

export function Toast({ message }: ToastProps) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {message ? (
        <div className="tf-toast" data-testid="toast">
          {message}
        </div>
      ) : null}
    </div>
  );
}
