'use client';
import { useEffect, useState } from 'react';

/**
 * The entrance: the logo builds on black, then lifts to show the machine film.
 *
 * Plays once, on somebody's first visit, for about a second and a half. The
 * small script in app/page.tsx hides it before the first paint on every
 * later visit, for people who asked for less motion, and for links that point
 * at a section. The animation is CSS and ends by itself, so a slow connection
 * can never leave it lying over the page.
 *
 * Scrolling is never locked, and any tap, key or scroll ends it early.
 */
export default function ApertureIntro() {
  const [show, setShow] = useState(true);

  useEffect(() => {
    if (document.documentElement.dataset.intro === 'off') { setShow(false); return; }
    const done = () => setShow(false);
    const t = setTimeout(done, 1700);
    const events = ['click', 'keydown', 'wheel', 'touchmove'] as const;
    for (const ev of events) addEventListener(ev, done, { passive: true, once: true });
    return () => {
      clearTimeout(t);
      for (const ev of events) removeEventListener(ev, done);
    };
  }, []);

  if (!show) return null;

  return (
    <div aria-hidden className="intro" data-testid="aperture-intro">
      <div className="intro-shade" />
      <div className="intro-logo">
        <img className="intro-ring" src="/mark-ring.webp" alt="" width={640} height={640} />
        <img className="intro-bubble" src="/mark-bubble.webp" alt="" width={520} height={520} />
        <div className="intro-words">
          <span className="intro-name">Genest Jan Ramirez</span>
          <span className="intro-tag">Connect, Engage, Succeed</span>
        </div>
      </div>
    </div>
  );
}
