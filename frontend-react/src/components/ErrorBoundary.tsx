import React from 'react';
import styles from './ErrorBoundary.module.css';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Global error boundary — catches render-time exceptions so a single
 * broken component cannot crash the whole app.  Shows a HUD-styled
 * fallback with an option to reload.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return <>{this.props.fallback}</>;

      return (
        <div className={styles.errorShell}>
          <div className={styles.errorTitle}>
            ⚠ SYSTEM ERROR
          </div>
          <p className={styles.errorMessage}>
            {this.state.error?.message ?? 'An unexpected error occurred.'}
          </p>
          <div className={styles.actionRow}>
            <button
              onClick={this.handleReload}
              className={styles.actionButton}
            >
              RETRY
            </button>
            <button
              onClick={() => window.location.reload()}
              className={`${styles.actionButton} ${styles.secondaryActionButton}`}
            >
              RELOAD PAGE
            </button>
          </div>
        </div>
      );
    }

    return <>{this.props.children}</>;
  }
}
