'use client';
import { useMemo, useState, type ReactNode } from 'react';

/** A heart-shaped card sealed in an envelope. Tapping it opens the gift and reveals `children`. */
export function GiftReveal({ from, to, children, onOpened }: { from: string; to?: string; children: ReactNode; onOpened?: () => void }) {
  const [stage, setStage] = useState<'sealed' | 'opening' | 'open'>('sealed');
  const open = () => {
    if (stage !== 'sealed') return;
    setStage('opening');
    try { navigator.vibrate?.(40); } catch { /* not supported */ }
    setTimeout(() => { setStage('open'); onOpened?.(); }, 1500);
  };
  const hearts = useMemo(() => Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2 + Math.random() * 0.4;
    const d = 140 + Math.random() * 220;
    return {
      dx: `${Math.cos(a) * d}px`, dy: `${Math.sin(a) * d - 120}px`, rot: `${Math.random() * 80 - 40}deg`,
      dur: `${1.4 + Math.random() * 1.2}s`, delay: `${0.3 + Math.random() * 0.5}s`, size: 12 + Math.random() * 22,
      color: ['#F7A8B8', '#E86A8A', '#F3C9A8', '#FFD6E0', '#C6A36B'][i % 5],
    };
  }), []);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#5A2632,#2A1418_60%,#160B0E)] px-6 py-16 text-center">
      <div className="pointer-events-none absolute inset-6 border border-[#F7A8B8]/20" />
      {stage !== 'open' ? (
        <>
          <p className="eyebrow mb-3 text-[#F7C6D0]">A gift for {to || 'you'}</p>
          <h1 className="mb-10 font-serif text-3xl text-ivory sm:text-5xl">From {from}, with love</h1>
          <button
            onClick={open}
            aria-label="Open your gift"
            className="relative h-[230px] w-[300px] cursor-pointer [perspective:900px] focus:outline-none sm:h-[260px] sm:w-[340px]"
          >
            {/* the heart card, rising out of the envelope when opened */}
            <div className={`absolute inset-x-0 top-[6%] z-10 flex justify-center ${stage === 'opening' ? 'gift-rise' : 'gift-beat'}`}>
              <Heart className="h-[170px] w-[180px] drop-shadow-[0_10px_30px_rgba(232,106,138,.45)]" />
            </div>
            {/* envelope */}
            <div className="absolute inset-x-0 bottom-0 z-20 h-[62%] rounded-b-md bg-[#F4E3DC] shadow-[0_20px_50px_rgba(0,0,0,.45)]">
              <div className="absolute inset-0 rounded-b-md bg-[linear-gradient(155deg,transparent_49.5%,#E9D2C9_50%),linear-gradient(205deg,transparent_49.5%,#EBD6CD_50%)]" />
              <div className="absolute inset-x-0 bottom-3 font-serif text-sm italic text-[#8A5A60]">tap to open</div>
            </div>
            <div className={`absolute inset-x-0 top-[38%] z-30 h-[40%] origin-top ${stage === 'opening' ? 'gift-flap z-0' : ''}`}>
              <div className="h-full w-full bg-[#EED9D0] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
            </div>
            <div className="absolute left-1/2 top-[58%] z-40 -translate-x-1/2 -translate-y-1/2">
              {stage === 'sealed' && <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C2405F] font-serif text-lg text-white shadow-md">{from.slice(0, 1).toUpperCase()}</span>}
            </div>
          </button>
          {stage === 'opening' && (
            <div className="pointer-events-none absolute left-1/2 top-1/2">
              {hearts.map((h, i) => (
                <span key={i} className="gift-float absolute" style={{ ['--dx' as string]: h.dx, ['--dy' as string]: h.dy, ['--rot' as string]: h.rot, ['--dur' as string]: h.dur, ['--delay' as string]: h.delay } as React.CSSProperties}>
                  <Heart className="block" style={{ width: h.size, height: h.size }} fill={h.color} />
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="gift-in flex flex-col items-center">{children}</div>
      )}
    </main>
  );
}

export function Heart({ className, style, fill }: { className?: string; style?: React.CSSProperties; fill?: string }) {
  return (
    <svg viewBox="0 0 100 92" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id="gift-heart" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFD6E0" /><stop offset=".55" stopColor="#F7A8B8" /><stop offset="1" stopColor="#E86A8A" />
        </linearGradient>
      </defs>
      <path d="M50 90 C 18 66, 0 48, 0 26 C 0 11, 11 0, 26 0 C 37 0, 45 6, 50 15 C 55 6, 63 0, 74 0 C 89 0, 100 11, 100 26 C 100 48, 82 66, 50 90 Z" fill={fill ?? 'url(#gift-heart)'} />
      {!fill && <path d="M22 16 C 14 18, 10 26, 12 34" stroke="#fff" strokeOpacity=".6" strokeWidth="4" strokeLinecap="round" fill="none" />}
    </svg>
  );
}
