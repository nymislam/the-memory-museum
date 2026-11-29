'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MuseumData } from '@/lib/types';
import type { RoomLayout } from '@/lib/palace/layout';
import { GOLD } from './materials';
import { Label } from './Label';

type Screen = NonNullable<RoomLayout['screen']>;

/** The film shown in the cinema: the couple's video if they have one, otherwise their photographs. */
function pickContent(museum: MuseumData) {
  const finalRoom = [...museum.rooms].sort((a, b) => b.position - a.position)[0];
  const videos = museum.memories.filter((m) => m.kind === 'video' && m.videoUrl);
  const video = videos.find((m) => m.roomId === finalRoom?.id) ?? videos[0] ?? null;
  const photos = museum.memories.filter((m) => m.kind === 'photo' && m.imageUrl).map((m) => m.imageUrl!).slice(0, 12);
  return { videoUrl: video?.videoUrl ?? null, photos };
}

const SLIDE_SECONDS = 5;
const FADE_SECONDS = 1.2;

/**
 * A large screen on the final room's back wall, with a loveseat in front of it.
 * Plays the couple's video on a loop (muted, like the frames), or a slow
 * slideshow of their photographs when there is no video.
 */
export function CinemaScreen({ screen, museum, active, modern }: { screen: Screen; museum: MuseumData; active: boolean; modern: boolean }) {
  const { videoUrl, photos } = useMemo(() => pickContent(museum), [museum]);
  const [video, setVideo] = useState<THREE.VideoTexture | null>(null);
  const [slides, setSlides] = useState<THREE.Texture[]>([]);
  const [wanted, setWanted] = useState(false);
  const el = useRef<HTMLVideoElement | null>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const slide = useRef({ index: 0, t: 0 });

  useEffect(() => { if (active) setWanted(true); }, [active]);

  useEffect(() => {
    if (!wanted) return;
    if (videoUrl) {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = videoUrl;
      const tex = new THREE.VideoTexture(v);
      tex.colorSpace = THREE.SRGBColorSpace;
      el.current = v;
      v.play().catch(() => {});
      setVideo(tex);
      return () => { v.pause(); v.removeAttribute('src'); v.load(); tex.dispose(); el.current = null; setVideo(null); };
    }
    let disposed = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const loaded: THREE.Texture[] = [];
    photos.forEach((url) => loader.load(url, (t) => {
      if (disposed) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace;
      loaded.push(t);
      setSlides([...loaded]);
    }));
    return () => { disposed = true; loaded.forEach((t) => t.dispose()); setSlides([]); };
  }, [wanted, videoUrl, photos]);

  useEffect(() => {
    const v = el.current;
    if (!v) return;
    if (active) v.play().catch(() => {}); else v.pause();
  }, [active, video]);

  // Slideshow: hold each photograph, fading through black between them.
  useFrame((_, dt) => {
    const m = mat.current;
    if (!m || video || slides.length === 0) return;
    const s = slide.current;
    s.t += dt;
    if (s.t > SLIDE_SECONDS) { s.t = 0; s.index = (s.index + 1) % slides.length; }
    const tex = slides[s.index % slides.length];
    if (m.map !== tex) { m.map = tex; m.needsUpdate = true; }
    const fadeIn = Math.min(1, s.t / FADE_SECONDS);
    const fadeOut = Math.min(1, (SLIDE_SECONDS - s.t) / FADE_SECONDS);
    m.color.setScalar(Math.max(0, Math.min(fadeIn, fadeOut)));
  });

  // Fit a photograph inside the 16:9 screen without stretching it.
  const current = video ?? slides[slide.current.index % Math.max(1, slides.length)] ?? null;
  const img = current?.image as { width?: number; height?: number; videoWidth?: number; videoHeight?: number } | undefined;
  const iw = img?.videoWidth || img?.width || 16;
  const ih = img?.videoHeight || img?.height || 9;
  const aspect = iw / ih;
  const [pw, ph] = aspect > screen.width / screen.height
    ? [screen.width, screen.width / aspect]
    : [screen.height * aspect, screen.height];

  const bezel = modern ? 0.06 : 0.2;
  return (
    <group position={[0, screen.y, screen.z]}>
      {/* frame and black screen */}
      <mesh position={[0, 0, -0.02]} material={GOLD}>
        <boxGeometry args={[screen.width + bezel * 2, screen.height + bezel * 2, 0.08]} />
      </mesh>
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[screen.width, screen.height]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
      {current && (
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[pw, ph]} />
          <meshBasicMaterial ref={mat} map={video ?? undefined} toneMapped={false} />
        </mesh>
      )}
      <Label
        lines={[{ text: 'OUR FILM', size: 46, font: 'sans', spacing: 0.5, color: modern ? '#E9E5DF' : '#E6CFA0', weight: 500 }]}
        width={2.4}
        position={[0, screen.height / 2 + bezel + 0.35, 0.03]}
      />
      {/* the screen's glow on the room */}
      {active && <pointLight position={[0, -0.2, 2.2]} color="#DCE6FF" intensity={14} distance={10} decay={2} />}
    </group>
  );
}
