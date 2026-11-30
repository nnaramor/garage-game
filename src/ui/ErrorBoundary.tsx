import { Component, type ErrorInfo, type ReactNode } from 'react';
import { backupNow } from '../db/backup';
import { useApp } from '../store/app';

interface State {
  error: Error | null;
}

/**
 * If a screen crashes, show a way out instead of a blank page: save a backup, or go back home.
 * Your data is in the phone's storage either way; this just keeps it reachable.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen crashed', error, info.componentStack);
  }

  private home = () => {
    useApp.setState({ screen: 'home' });
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-4 px-6 text-center">
        <p className="font-display text-xs tracking-[.14em] text-[#ff9d90]">SOMETHING BROKE</p>
        <h1 className="font-display text-3xl font-bold">Misdeal.</h1>
        <p className="text-[15px] leading-6 text-muted">
          This screen hit a bug. Your players, hands and progress are still saved on this phone. Saving a backup first is a good idea.
        </p>
        <p className="break-words rounded-lg bg-raised p-2 font-mono text-xs text-[#cfd9d3]">{this.state.error.message}</p>
        <button onClick={() => void backupNow()} className="min-h-12 rounded-xl border border-line bg-raised font-display font-semibold">Save a backup</button>
        <button onClick={this.home} className="min-h-12 rounded-xl bg-gold font-display font-semibold text-[#1a1208]">Back to home</button>
      </div>
    );
  }
}
