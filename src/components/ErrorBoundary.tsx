import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally avoid logging raw stack traces or client data in production
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen w-full bg-canvas text-ink flex items-center justify-center p-6">
          <section
            role="alert"
            className="w-full max-w-[460px] plane-elevated rounded-[var(--radius-panel)] p-8 space-y-5"
          >
            <h1 className="font-display text-[1.44rem] font-semibold text-ink tracking-tight">
              Workspace hit an unexpected error
            </h1>
            <p className="text-[0.9375rem] text-ink-secondary leading-relaxed">
              No personal data is stored by Scam Dojo. Reload to start a fresh round with the
              built-in practice set.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[46px] px-5 py-2.5 font-semibold text-[0.9375rem] rounded-[var(--radius-control)] btn-tactile-primary transition-colors"
            >
              Reload workspace
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
