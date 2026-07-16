import { Component, type ErrorInfo, type ReactNode } from 'react';

import { logger } from '@core/utils';

import { ErrorState } from './ErrorState';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Root error boundary. Catches render-time crashes, logs them via the logger seam,
 * and shows the standard ErrorState with a reset action. (These are recovered, so they
 * count as non-fatal — Crashlytics is set to fatal + ANR only, so they aren't reported.)
 * Must sit INSIDE Theme + i18n.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error(error, { componentStack: info.componentStack });
  }

  private readonly reset = (): void => this.setState({ error: null });

  override render(): ReactNode {
    if (this.state.error) {
      return <ErrorState error={this.state.error} onRetry={this.reset} />;
    }
    return this.props.children;
  }
}
