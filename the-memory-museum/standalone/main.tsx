import { createRoot } from 'react-dom/client';
import { useMemo, useState } from 'react';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import './tw.css';
import MuseumExperience from '@/components/museum/MuseumExperience';
import { DEMO_AVATARS, DEMO_MUSEUM } from '@/lib/data/demo';
import type { ThemeId, Visitor } from '@/lib/types';
import { GiftReveal } from '@/components/gift/GiftReveal';
import { THEME_LABEL } from '@/lib/plans';

// A self-contained build of the demonstration museum, with no server or database.
const baseMuseum = {
  ...DEMO_MUSEUM,
  memories: DEMO_MUSEUM.memories.map((m) => (m.videoUrl ? { ...m, videoUrl: m.videoUrl.replace(/^\//, '') } : m)),
};

function Demo() {
  const [who, setWho] = useState(0);
  const [visit, setVisit] = useState<{ visitor: Visitor; companion: Visitor } | null>(null);
  const params = new URLSearchParams(location.search);
  const [gift, setGift] = useState(!params.has('skipgift'));
  const [theme, setTheme] = useState<ThemeId>(params.get('theme') === 'modern' ? 'modern' : 'palace');
  const museum = useMemo(() => ({ ...baseMuseum, theme }), [theme]);

  if (gift && !visit) {
    return (
      <GiftReveal from={museum.partnerTwo} to={museum.partnerOne}>
        <p className="eyebrow text-[#F7C6D0]">{museum.partnerTwo} built you a museum</p>
        <h1 className="mt-5 max-w-2xl font-serif text-4xl leading-tight text-ivory sm:text-6xl">{museum.name}</h1>
        <div className="rule mt-7" />
        <p className="mt-7 max-w-lg font-serif text-xl italic text-beige">Every room holds a memory of the two of you.</p>
        <button className="btn-gold mt-10" onClick={() => setGift(false)}>Open the museum</button>
      </GiftReveal>
    );
  }

  if (visit) {
    return <MuseumExperience museum={museum} visitor={visit.visitor} companion={visit.companion} demo onExit={() => setVisit(null)} />;
  }
  const names = [museum.partnerOne, museum.partnerTwo];
  const enter = () => setVisit({
    visitor: { id: `demo-${Math.random().toString(36).slice(2, 10)}`, name: names[who], avatar: DEMO_AVATARS[who] },
    companion: { id: 'companion', name: names[1 - who], avatar: DEMO_AVATARS[1 - who] },
  });

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(198,163,107,.22),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-6 border border-gold/20" />
      <p className="eyebrow animate-fade">The Memory Museum · Demo</p>
      <h1 className="mt-6 animate-fadeUp font-serif text-5xl leading-none sm:text-7xl">
        {museum.partnerOne}<span className="mx-4 font-light italic text-gold">&amp;</span>{museum.partnerTwo}
      </h1>
      <div className="rule mt-8" />
      <p className="mt-8 max-w-xl animate-fadeUp font-serif text-xl italic text-beige sm:text-2xl">“{museum.welcomeMessage}”</p>
      <div className="mt-10">
        <p className="field-label">Who is visiting?</p>
        <div className="flex justify-center gap-3">
          {names.map((n, i) => (
            <button key={n} onClick={() => setWho(i)} className={`border px-6 py-2 font-serif text-xl transition ${who === i ? 'border-gold bg-gold text-ink' : 'border-gold/40 text-ivory hover:border-gold'}`}>{n}</button>
          ))}
        </div>
      </div>
      <div className="mt-8">
        <p className="field-label">Museum style</p>
        <div className="flex justify-center gap-3">
          {(['palace', 'modern'] as const).map((t) => (
            <button key={t} onClick={() => setTheme(t)} className={`border px-5 py-2 text-sm transition ${theme === t ? 'border-gold bg-gold text-ink' : 'border-gold/40 text-ivory hover:border-gold'}`}>{THEME_LABEL[t]}</button>
          ))}
        </div>
      </div>
      <button onClick={enter} className="btn-gold mt-10">Enter the museum</button>
      <p className="mt-6 max-w-md text-xs leading-relaxed text-beige/70">
        Walk with W A S D or the on-screen joystick, drag to look around, click a golden frame to open a memory.
        Keys 1–5 to dance, hug, kiss, make a heart or wave · F to sit. Your partner’s avatar walks with you.
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Demo />);
