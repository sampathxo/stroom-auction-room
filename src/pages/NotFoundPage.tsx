import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6">
      <div className="charcoal-surface gold-border-glow rounded-2xl p-8 max-w-md w-full text-center space-y-4">
        <div className="font-mono text-4xl font-bold gold-gradient-text">404</div>
        <h1 className="font-display text-2xl uppercase tracking-wide text-white">
          Page Not Found
        </h1>
        <p className="text-sm text-zinc-400">
          The requested auction route does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D4AF37] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Live Room
        </Link>
      </div>
    </div>
  );
}
