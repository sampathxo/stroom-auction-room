import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('STROOM ErrorBoundary caught:', error, info);
  }

  handleReload = (): void => {
    window.location.href = '/';
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090A0D] text-[#F4F1EA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full charcoal-surface gold-border-glow rounded-2xl p-8 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.25em] text-[#D4AF37]">
                STROOM – THE AUCTION ROOM
              </p>
              <h1 className="font-display text-2xl tracking-wide uppercase">
                Application Error Detected
              </h1>
              <p className="text-sm text-zinc-400 break-words">{this.state.message}</p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-semibold text-sm hover:brightness-110 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Return to Live Auction Room
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
