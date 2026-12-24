'use client';
import { useEffect } from 'react';
import { bindSound } from '@/lib/sound';

/**
 * Page-wide behaviour that needs one listener rather than one per element:
 * scroll reveals, card tilt, button pull, and sound. Renders nothing.
 */
export default function Effects() {
  useEffect(() => bindSound(), []);

  useEffect(() => {
    // iOS only applies :active styles once a touch listener exists.
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop);
  }, []);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only what is still off the bottom of the screen is hidden, so nothing
    // that has been read disappears when scripts arrive late.
    const waiting = Array.from(document.querySelectorAll<HTMLElement>('.reveal'))
      .filter((el) => el.getBoundingClientRect().top > innerHeight);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        // Anything already passed (a jump down the page) shows as well.
        if (!e.isIntersecting && e.boundingClientRect.top > 0) continue;
        e.target.classList.remove('is-waiting');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -80px 0px' });
    waiting.forEach((el) => { el.classList.add('is-waiting'); io.observe(el); });
    return () => { io.disconnect(); waiting.forEach((el) => el.classList.remove('is-waiting')); };
  }, []);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!matchMedia('(hover:hover)').matches) return;
    let last: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-magnetic],[data-tilt]') ?? null;
      if (last && last !== el) last.style.transform = '';
      last = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (el.dataset.magnetic) {
        // Magnetic pull, max 12px. BRIEF 6.6.
        const pull = (d: number) => Math.max(-12, Math.min(12, d * 0.3));
        el.style.transform = `translate(${pull(e.clientX - r.left - r.width / 2)}px, ${pull(e.clientY - r.top - r.height / 2)}px)`;
      } else {
        // Pointer tilt. BRIEF 6.6.
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(1000px) rotateY(${px * 8}deg) rotateX(${-py * 8}deg) scale(1.02)`;
      }
    };
    const leave = () => { if (last) last.style.transform = ''; last = null; };
    document.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      document.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);

  return null;
}
