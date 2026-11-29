'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { GiftReveal } from '@/components/gift/GiftReveal';
import { Notice, SiteHeader } from '@/components/site/Chrome';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { useSession } from '@/lib/supabase/useSession';

interface Preview { museum_name: string; partner_one: string | null; valid: boolean }

/**
 * The gift version of a partner invitation: the same private, single-use token,
 * opened as a heart card before the museum is revealed.
 */
export default function GiftPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { loading, session } = useSession();
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const wellFormed = /^[0-9a-f]{64}$/.test(token);

  useEffect(() => {
    if (!isSupabaseConfigured || !wellFormed) { setPreview(null); return; }
    getSupabase().rpc('get_invitation', { p_token: token }).then(({ data }) => setPreview((Array.isArray(data) ? data[0] : data) ?? null));
  }, [token, wellFormed]);

  const accept = async () => {
    setBusy(true); setError('');
    const { data, error } = await getSupabase().rpc('accept_invitation', { p_token: token });
    if (error) { setError(error.message); setBusy(false); return; }
    router.push(`/museum/${data as string}`);
  };

  if (preview === undefined || loading) return <><SiteHeader /><Notice title="Wrapping your gift…"><p>One moment.</p></Notice></>;
  if (!preview || !preview.valid) {
    return (
      <>
        <SiteHeader />
        <Notice title="This gift has already been opened">
          <p>The link has been used, was withdrawn, or has expired. Ask for a new one.</p>
          <Link href="/" className="btn-ghost">Return home</Link>
        </Notice>
      </>
    );
  }

  const next = encodeURIComponent(`/gift/${token}`);
  const from = preview.partner_one || 'Someone who loves you';
  return (
    <GiftReveal from={from}>
      <p className="eyebrow text-[#F7C6D0]">{from} built you a museum</p>
      <h1 className="mt-5 max-w-2xl font-serif text-4xl leading-tight text-ivory sm:text-6xl">{preview.museum_name}</h1>
      <div className="rule mt-7" />
      <p className="mt-7 max-w-lg font-serif text-xl italic text-beige">Every room holds a memory of the two of you. Only you two will ever be able to walk through it.</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        {session ? (
          <button className="btn-gold" disabled={busy} onClick={accept}>{busy ? 'Opening the doors…' : 'Enter our museum'}</button>
        ) : (
          <>
            <Link className="btn-gold" href={`/signup?next=${next}`}>Create an account to enter</Link>
            <Link className="btn-ghost" href={`/login?next=${next}`}>I already have one</Link>
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    </GiftReveal>
  );
}
