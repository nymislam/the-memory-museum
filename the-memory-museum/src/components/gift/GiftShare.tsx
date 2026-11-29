'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Heart } from './GiftReveal';

/** Draws a printable/sendable heart card with the gift's QR code. */
async function drawCard(link: string, from: string, museumName: string): Promise<string> {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createRadialGradient(W / 2, H * 0.3, 50, W / 2, H * 0.4, H * 0.8);
  bg.addColorStop(0, '#5A2632'); bg.addColorStop(0.6, '#2A1418'); bg.addColorStop(1, '#160B0E');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(247,168,184,.35)'; g.lineWidth = 3; g.strokeRect(40, 40, W - 80, H - 80);
  // heart
  const hx = W / 2, hy = 330, s = 4.2;
  g.save(); g.translate(hx - 50 * s, hy - 46 * s); g.scale(s, s);
  const p = new Path2D('M50 90 C 18 66, 0 48, 0 26 C 0 11, 11 0, 26 0 C 37 0, 45 6, 50 15 C 55 6, 63 0, 74 0 C 89 0, 100 11, 100 26 C 100 48, 82 66, 50 90 Z');
  const hg = g.createLinearGradient(0, 0, 100, 92);
  hg.addColorStop(0, '#FFD6E0'); hg.addColorStop(0.55, '#F7A8B8'); hg.addColorStop(1, '#E86A8A');
  g.shadowColor = 'rgba(232,106,138,.5)'; g.shadowBlur = 40; g.fillStyle = hg; g.fill(p); g.restore();
  g.textAlign = 'center';
  g.fillStyle = '#F7C6D0'; g.font = '500 30px Inter, sans-serif';
  g.fillText('A GIFT FOR YOU', W / 2, 640);
  g.fillStyle = '#F6EFE6'; g.font = 'italic 64px "Cormorant Garamond", Georgia, serif';
  g.fillText(`From ${from}, with love`, W / 2, 720);
  g.fillStyle = '#D9C6B4'; g.font = '36px "Cormorant Garamond", Georgia, serif';
  g.fillText(museumName, W / 2, 780);
  // QR on a cream tile
  const qr = await QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#2A1418', light: '#F6EFE6' } });
  const img = new Image(); img.src = qr; await img.decode();
  g.fillStyle = '#F6EFE6'; g.fillRect(W / 2 - 200, 830, 400, 400);
  g.drawImage(img, W / 2 - 180, 850, 360, 360);
  g.fillStyle = '#F7C6D0'; g.font = '500 26px Inter, sans-serif';
  g.fillText('SCAN TO OPEN', W / 2, 1280);
  return c.toDataURL('image/png');
}

export function GiftShare({ link, from, museumName }: { link: string; from: string; museumName: string }) {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 240, color: { dark: '#2A1418', light: '#F6EFE6' } }).then(setQr); }, [link]);
  const message = `I made something for you ❤️ Open it: ${link}`;
  const download = async () => {
    const url = await drawCard(link, from, museumName);
    const a = document.createElement('a'); a.href = url; a.download = 'our-museum-gift.png'; a.click();
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: museumName, text: 'I made something for you ❤️', url: link }); return; } catch { /* cancelled */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  };
  return (
    <div className="space-y-4 border border-[#F7A8B8]/40 bg-[#2A1418]/60 p-4">
      <div className="flex items-center gap-4">
        <Heart className="h-12 w-12 shrink-0" />
        <div className="min-w-0">
          <p className="font-serif text-xl text-ivory">Send it as a gift</p>
          <p className="text-xs text-beige">They open a heart card first, then walk into your museum.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {qr && <img src={qr} alt="QR code for the gift link" className="h-32 w-32" />}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="break-all font-mono text-xs text-ivory">{link}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-small" onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy gift link'}</button>
            <button className="btn-small" onClick={share}>Share</button>
            <button className="btn-small" onClick={download}>Download heart card</button>
          </div>
        </div>
      </div>
    </div>
  );
}
