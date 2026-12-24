'use client';
import { useEffect } from 'react';

/**
 * Smooth wheel scrolling (Lenis), for mouse and trackpad only.
 *
 * It does nothing on touch screens, so phones never download it and use the
 * browser's own scrolling. On desktop, links to a section glide there too;
 * both stop below the fixed header (scroll-padding-top in globals.css).
 */
export default function SmoothScroll() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;

    let raf = 0;
    let stop = () => {};
    let gone = false;
    void import('lenis').then(({ default: Lenis }) => {
      if (gone) return;
      const lenis = new Lenis({
        duration: 1.15,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        syncTouch: false,
        // The open menu holds the page still and scrolls by itself.
        virtualScroll: () => document.documentElement.style.overflow !== 'hidden',
      });
      const loop = (time: number) => { lenis.raf(time); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);

      const onClick = (e: MouseEvent) => {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href*="#"]');
        // Same page only. `Skip to content` stays with the browser, which moves the keyboard there.
        if (!a || a.pathname !== location.pathname || a.host !== location.host || a.classList.contains('skip-link')) return;
        const el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
        if (!el) return;
        e.preventDefault();
        history.pushState(null, '', a.hash);
        lenis.scrollTo(el, {
          // Keyboard users carry on from the section, as with a normal link.
          onComplete: () => { el.tabIndex = -1; el.focus({ preventScroll: true }); },
        });
      };
      document.addEventListener('click', onClick);
      stop = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener('click', onClick);
        lenis.destroy();
      };
    }).catch(() => {});
    return () => { gone = true; stop(); };
  }, []);
  return null;
}
