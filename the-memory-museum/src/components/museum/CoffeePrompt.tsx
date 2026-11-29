'use client';
import { useState } from 'react';

const COFFEE_URL = process.env.NEXT_PUBLIC_COFFEE_URL ?? '';

/** Shown when visitors leave a free museum. Entirely optional and easy to skip. */
export function CoffeePrompt({ onDone }: { onDone: () => void }) {
  const [thanks, setThanks] = useState(false);
  const buy = () => {
    if (COFFEE_URL) {
      window.open(COFFEE_URL, '_blank', 'noopener,noreferrer');
      onDone();
    } else {
      setThanks(true);
    }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Buy us a coffee" className="pointer-events-auto absolute inset-0 z-50 flex animate-fade items-center justify-center bg-ink/85 p-6 backdrop-blur-md">
      <div className="w-full max-w-md border border-gold/40 bg-[#1E1812] p-8 text-center">
        <svg viewBox="0 0 48 48" aria-hidden className="mx-auto h-12 w-12 text-gold" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
          <path d="M10 20h24v9a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10z" /><path d="M34 23h3a4 4 0 0 1 0 8h-3.5" /><path d="M17 9c-1.5 2 1.5 3 0 5M23 7c-1.5 2 1.5 3 0 5M29 9c-1.5 2 1.5 3 0 5" />
        </svg>
        <p className="eyebrow mt-5">Thank you for visiting</p>
        <h2 className="mt-3 font-serif text-3xl">Enjoyed your museum?</h2>
        <p className="mt-4 text-sm leading-relaxed text-beige">
          Free museums are kept open by kind visitors. If this made you smile, you can buy the LAUGNA DIGITALE team a coffee.
        </p>
        {thanks ? (
          <p className="mt-6 text-sm text-gold">Thank you! Coffee payments are being set up — please come back soon.</p>
        ) : (
          <button className="btn-gold mt-7 w-full" onClick={buy}>Buy us a coffee · $2</button>
        )}
        <button className="mt-4 font-sans text-[11px] uppercase tracking-[0.24em] text-beige/70 underline-offset-4 hover:text-ivory hover:underline" onClick={onDone}>
          {thanks ? 'Continue' : 'Skip'}
        </button>
      </div>
    </div>
  );
}
