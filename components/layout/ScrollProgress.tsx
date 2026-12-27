'use client';
import { useEffect, useRef } from 'react';

/** Thin amber line across the top. Eases towards the scroll position, then sleeps. */
export default function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let cur = 0;
    const loop = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const want = max > 0 ? Math.min(scrollY / max, 1) : 0;
      cur += (want - cur) * 0.2;
      const settled = Math.abs(want - cur) < 0.001;
      if (settled) cur = want;
      if (ref.current) ref.current.style.transform = `scaleX(${cur.toFixed(4)})`;
      raf = settled ? 0 : requestAnimationFrame(loop);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake, { passive: true });
    wake();
    return () => { removeEventListener('scroll', wake); removeEventListener('resize', wake); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      style={{ transform: 'scaleX(0)' }}
      className="fixed left-0 top-0 z-[70] h-[2px] w-full origin-left bg-signal"
    />
  );
}
