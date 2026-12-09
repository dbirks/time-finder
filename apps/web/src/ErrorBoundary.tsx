import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Top-level safety net (hotfix-clock): a render-time exception anywhere in
 * the app (e.g. a bad instant reaching the tz provider) must not leave a
 * blank `#root`. Shows a short message with a Reload button instead.
 *
 * The error is logged to the console only — nothing is sent anywhere, in
 * line with the app's no-remote-storage rule.
 */

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Console only, never remote.
    console.error('[time-finder] render error caught by ErrorBoundary', error, info);
  }

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 'var(--tf-space-4)',
          padding: 'var(--tf-space-6)',
          background: 'var(--tf-bg)',
          color: 'var(--tf-ink)',
          fontFamily: 'var(--tf-font)',
          textAlign: 'center',
        }}
      >
        <p style={{ margin: 0, fontSize: '1.1rem' }}>Something went wrong. Reload to try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            minHeight: 'var(--tf-touch)',
            padding: 'var(--tf-space-2) var(--tf-space-6)',
            borderRadius: 'var(--tf-radius-pill)',
            border: '1px solid var(--tf-line)',
            background: 'var(--tf-card)',
            color: 'var(--tf-ink)',
            font: 'inherit',
            cursor: 'pointer',
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}
