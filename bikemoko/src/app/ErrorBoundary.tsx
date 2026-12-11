import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** `app` covers the whole screen, `route` sits inside the shell so the menu keeps working. */
  scope?: 'app' | 'route';
}

/** Catches a crash in the screen below and shows a friendly page with a Reload button instead of a blank screen. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen crashed', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    const full = this.props.scope !== 'route';
    return (
      <div role="alert" className={full ? 'grid h-full min-h-screen place-items-center bg-bg p-6 text-ink' : 'grid place-items-center p-6 text-ink'}>
        <div className="max-w-sm text-center">
          <h2 className="text-xl font-bold">Something went wrong</h2>
          <p className="mt-2 text-sm text-muted">Your saved work is safe. Reload to carry on.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-brand px-6 font-semibold text-brand-ink"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
