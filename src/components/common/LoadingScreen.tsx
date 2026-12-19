export function LoadingScreen({ label = 'Syncing Auction Room...' }: { label?: string }) {
  return (
    <div className="min-h-[55vh] flex flex-col items-center justify-center gap-4 p-8">
      <div className="relative w-12 h-12">
        <div className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/20" />
        <div className="absolute inset-0 rounded-full border-2 border-t-[#F5C451] animate-spin" />
      </div>
      <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-medium">
        {label}
      </p>
    </div>
  );
}
