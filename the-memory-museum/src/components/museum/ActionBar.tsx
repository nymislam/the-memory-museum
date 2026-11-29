'use client';
import { useEffect, type ReactNode } from 'react';
import type { ActionKind } from '@/lib/types';
import { isCouple, requestAction } from '@/lib/actions';
import { useExperience } from '@/lib/store';

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

const ITEMS: { kind: ActionKind; label: string; key: string; code: string; icon: ReactNode }[] = [
  { kind: 'dance', label: 'Dance', key: '1', code: 'Digit1', icon: icon('M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z') },
  { kind: 'hug', label: 'Hug', key: '2', code: 'Digit2', icon: icon('M8 7a2.5 2.5 0 1 0 0-.01M16 7a2.5 2.5 0 1 0 0-.01M3 21c0-4 2.5-7 5-7 1.6 0 2.8.8 4 2 1.2-1.2 2.4-2 4-2 2.5 0 5 3 5 7M6 16c2 1.5 4 2 6 2s4-.5 6-2') },
  { kind: 'kiss', label: 'Kiss', key: '3', code: 'Digit3', icon: icon('M2.5 12c2.5-3.5 5.5-4.5 9.5-2 4-2.5 7-1.5 9.5 2-2.5 4-6 6-9.5 6s-7-2-9.5-6zM2.5 12h19') },
  { kind: 'heart', label: 'Heart', key: '4', code: 'Digit4', icon: icon('M12 20s-7.5-4.6-9.4-9.3C1.4 7.6 3.4 4.5 6.6 4.5c2.2 0 3.6 1.3 5.4 3.3 1.8-2 3.2-3.3 5.4-3.3 3.2 0 5.2 3.1 4 6.2C19.5 15.4 12 20 12 20z') },
  { kind: 'wave', label: 'Wave', key: '5', code: 'Digit5', icon: icon('M7 11V5.5a1.5 1.5 0 0 1 3 0V10M10 10V3.5a1.5 1.5 0 0 1 3 0V10M13 10V4.5a1.5 1.5 0 0 1 3 0V11M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7c-2.4 0-4-1-5.2-3L4 13.6a1.5 1.5 0 0 1 2.6-1.5L7 13') },
  { kind: 'sit', label: 'Sit', key: 'F', code: 'KeyF', icon: icon('M7 3v9h10v9M7 12v9M17 12V8') },
];

/** Activity buttons. Couple activities need the partner nearby; sitting needs a free seat. */
export function ActionBar({ touch }: { touch: boolean }) {
  const { nearPartner, nearSeat, myAction, outgoing, open, set } = useExperience();

  const run = (kind: ActionKind) => {
    const hint = requestAction(kind);
    if (hint) set({ toast: hint });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (useExperience.getState().open) return;
      const item = ITEMS.find((i) => i.code === e.code);
      if (item) { e.preventDefault(); const hint = requestAction(item.kind); if (hint) useExperience.getState().set({ toast: hint }); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  if (open) return null;

  return (
    <div
      className={touch
        ? 'pointer-events-auto absolute bottom-8 right-3 flex flex-col gap-2'
        : 'pointer-events-auto absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2'}
    >
      {!touch && (
        <p className="font-sans text-[10px] uppercase tracking-[0.24em] text-ivory/70 drop-shadow">
          {myAction !== 'none' && myAction !== 'sit' ? 'Move to stop'
            : outgoing ? `Asking ${outgoing.name}…`
            : nearPartner ? `Together with ${nearPartner.name}` : 'Moments'}
        </p>
      )}
      <div className={touch ? 'flex flex-col gap-2' : 'flex gap-1.5'}>
        {ITEMS.map((it) => {
          const active = myAction === it.kind;
          const couple = isCouple(it.kind);
          const available = it.kind === 'sit' ? nearSeat : couple ? Boolean(nearPartner) || active : true;
          const label = it.kind === 'sit' && active ? 'Stand' : it.label;
          return (
            <button
              key={it.kind}
              onClick={() => run(it.kind)}
              aria-pressed={active}
              title={couple && !available ? 'Walk closer to your partner' : it.kind === 'sit' && !available ? 'Walk up to a bench or chair' : `${label} (${it.key})`}
              className={`flex items-center justify-center border backdrop-blur-md transition ${touch ? 'h-12 w-12 rounded-full' : 'h-11 min-w-[4.5rem] flex-col gap-0.5 px-2'}
                ${active ? 'border-gold bg-gold text-ink' : available ? 'border-gold/50 bg-ink/60 text-gold hover:border-gold hover:bg-gold/15' : 'border-beige/15 bg-ink/40 text-beige/40'}`}
            >
              {it.icon}
              {!touch && <span className="font-sans text-[9px] uppercase tracking-[0.18em]">{label}<span className="ml-1 opacity-50">{it.key}</span></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
