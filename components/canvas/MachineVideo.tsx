'use client';
import { useEffect, useRef, useState } from 'react';
import { isOn, isRunning, onSoundChange } from '@/lib/sound';

/**
 * The machine, as film. Hero only.
 *
 * The still frame shows first. The film is fetched only after the page itself
 * has finished loading, and not at all for people who asked for less motion or
 * less data, or who are on a very slow connection: they keep the still frame.
 *
 * Two encodes of the same 8 second film. Phones show the frame near its native
 * size, so they get the small file; desktop crops and enlarges it, so it gets
 * the 1080 wide one. The source is chosen in script because browsers ignore
 * the media attribute on a video source.
 *
 * It pauses when it is off screen or the tab is hidden. Its own soundtrack is
 * heard only when the visitor has switched sound on and can see it.
 */
type Connection = { saveData?: boolean; effectiveType?: string };

export default function MachineVideo({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const net = (navigator as Navigator & { connection?: Connection }).connection;
    if (
      matchMedia('(prefers-reduced-motion: reduce)').matches
      || net?.saveData
      || /(^|-)(2g|3g)$/.test(net?.effectiveType ?? '')
    ) {
      setStill(true);
      return;
    }

    let inView = true;
    let fade = 0;
    let raf = 0;

    const ramp = () => {
      // isRunning: unmuting before the first tap makes browsers stop the film.
      const want = isOn() && isRunning() && inView ? 0.22 : 0;
      fade += (want - fade) * 0.08;
      v.volume = Math.max(0, Math.min(1, fade));
      v.muted = fade < 0.01;
      raf = Math.abs(want - fade) > 0.002 ? requestAnimationFrame(ramp) : 0;
    };
    // One chain only, or two would drive the same volume.
    const kick = () => { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(ramp); };

    const sync = () => {
      if (!v.src) return;
      if (document.hidden || !inView) v.pause();
      else v.play().catch((e: Error) => { if (e.name !== 'AbortError') setStill(true); });
    };

    const load = () => {
      // Some browsers only honour `muted` as a property, and refuse autoplay without it.
      v.muted = true;
      v.src = matchMedia('(min-width: 768px)').matches ? '/video/machine-hd.mp4' : '/video/machine.mp4';
      sync();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { timer = setTimeout(load, 200); };
    if (document.readyState === 'complete') soon();
    else addEventListener('load', soon, { once: true });

    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); kick(); }, { threshold: 0.05 });
    io.observe(v);
    document.addEventListener('visibilitychange', sync);
    const off = onSoundChange(kick);

    return () => {
      clearTimeout(timer);
      removeEventListener('load', soon);
      document.removeEventListener('visibilitychange', sync);
      io.disconnect();
      off();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (still) {
    return (
      <img className={`machine-film ${className}`} src="/video/poster.webp" alt="" aria-hidden width={720} height={1280} />
    );
  }
  return (
    <video
      ref={ref}
      className={`machine-film ${className}`}
      poster="/video/poster.webp"
      loop
      muted
      playsInline
      preload="none"
      aria-hidden
      tabIndex={-1}
      width={720}
      height={1280}
    />
  );
}
