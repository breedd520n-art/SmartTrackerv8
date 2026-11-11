type Size = 'sm' | 'md' | 'lg';

const SIZES: Record<Size, { box: string; pad: string; stroke: number }> = {
  sm: { box: 'w-9 h-9', pad: 'p-1.5', stroke: 2 },
  md: { box: 'w-10 h-10', pad: 'p-2', stroke: 2.2 },
  lg: { box: 'w-14 h-14', pad: 'p-3', stroke: 2.5 },
};

export function Logo({ size = 'md' }: { size?: Size }) {
  const s = SIZES[size];
  return (
    <div
      className={`relative ${s.box} rounded-xl bg-gradient-to-br from-emerald-400 via-teal-500 to-blue-600 flex items-center justify-center shadow-lg shadow-emerald-500/25 overflow-hidden`}
    >
      {/* glow sweep */}
      <div className="absolute inset-0 opacity-40 bg-gradient-to-tr from-transparent via-white/30 to-transparent" />
      {/* animated pulse dot */}
      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white/90 animate-ping" style={{ animationDuration: '2.5s' }} />
      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white" />
      {/* heartbeat line */}
      <svg viewBox="0 0 24 16" fill="none" className={`relative z-10 w-full ${s.pad}`} preserveAspectRatio="none">
        <path
          d="M1 8 H6 L8 3 L11 13 L13 6 L15 10 H23"
          stroke="white"
          strokeWidth={s.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="logo-beat"
        />
      </svg>
    </div>
  );
}
