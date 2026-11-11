export function AmbientBackground() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div className="absolute inset-0 bg-slate-950" />
      {/* Drifting color orbs */}
      <div
        className="absolute top-[-10%] left-[-5%] w-[45vw] h-[45vw] rounded-full blur-3xl opacity-20 animate-ambient"
        style={{ background: 'radial-gradient(circle, #10b981 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-[-15%] right-[-10%] w-[50vw] h-[50vw] rounded-full blur-3xl opacity-[0.15] animate-ambient-2"
        style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
      />
      <div
        className="absolute top-[40%] left-[30%] w-[30vw] h-[30vw] rounded-full blur-3xl opacity-[0.08] animate-ambient"
        style={{ background: 'radial-gradient(circle, #14b8a6 0%, transparent 70%)', animationDelay: '5s' }}
      />
      {/* Subtle grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.015]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
    </div>
  );
}
