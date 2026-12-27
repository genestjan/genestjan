'use client';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import MagneticButton from '@/components/ui/MagneticButton';
import SoundSwitch from '@/components/ui/SoundSwitch';

export type NavProps = {
  items: { label: string; href: string }[];
  booking: string;
  whatsapp: { label: string; href: string };
  /** On the home page links jump within the page; elsewhere they go home first. */
  home?: boolean;
};

export default function Nav({ items, booking, whatsapp, home = false }: NavProps) {
  const [stuck, setStuck] = useState(false);
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const to = (href: string) => (home ? href : `/${href}`);

  useEffect(() => {
    const on = () => setStuck(window.scrollY > 60);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  // Escape, a tap outside, or turning the phone wide all close the menu. The
  // page behind it does not scroll while it is open.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); toggle.current?.focus(); } };
    // A tap outside only closes the menu; it does not press what is underneath.
    const outside = (e: Event) => {
      if (header.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    // Tabbing out of the menu. Not `focusin`: that also fires on a tap, before the click.
    const tabbed = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && !header.current?.contains(document.activeElement)) close();
    };
    const wide = matchMedia('(min-width: 1024px)');
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.addEventListener('keydown', key);
    document.addEventListener('click', outside, true);
    document.addEventListener('keyup', tabbed);
    wide.addEventListener('change', close);
    return () => {
      document.documentElement.style.overflow = prev;
      document.removeEventListener('keydown', key);
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keyup', tabbed);
      wide.removeEventListener('change', close);
    };
  }, [open]);

  return (
    <header
      ref={header}
      className={`fixed inset-x-0 top-0 z-[65] transition-all duration-500 ${
        stuck || open ? 'border-b border-line bg-[rgba(6,8,13,0.82)] backdrop-blur-xl' : ''
      }`}
    >
      <div className="header-bar mx-auto flex max-w-content items-center justify-between gap-3 px-5 py-2 sm:px-8 lg:py-3">
        <a href={home ? '#top' : '/'} className="header-logo flex min-h-11 items-center gap-3">
          <img src="/logo-128.webp" alt="" width={34} height={34} className="h-[32px] w-[32px] shrink-0 object-contain" />
          <span className="font-display text-sm font-medium leading-tight tracking-tight text-paper min-[320px]:whitespace-nowrap">
            Genest Jan <span className="text-signal">Ramirez</span>
          </span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-4 whitespace-nowrap lg:flex xl:gap-7">
          {/* Contact is in the phone menu only: here "Book a call" stands in for it. */}
          {items.filter((n) => n.href !== '#contact').map((n) => (
            <a
              key={n.href}
              href={to(n.href)}
              className="mono-label py-3 text-muted transition-colors duration-300 hover:text-current"
            >
              {n.label}
            </a>
          ))}
          <SoundSwitch />
          <MagneticButton href={booking} external variant="ghost" className="!px-5 !py-2.5">
            Book a call
          </MagneticButton>
        </nav>

        <div className="header-tools flex shrink-0 items-center gap-2 lg:hidden">
          <MagneticButton href={booking} external variant="ghost" className="header-book min-h-11 !px-4 !py-2 !tracking-normal">
            Book a call
          </MagneticButton>
          <button
            ref={toggle}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="phone-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="needs-scripts flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-md text-paper"
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
          {/* No scripts, no menu: the same links are in the footer. */}
          <noscript>
            <a href="#site-links" className="mono-label flex min-h-11 items-center px-2 text-paper">Menu</a>
          </noscript>
        </div>
      </div>

      {open && (
        <nav
          id="phone-menu"
          aria-label="Mobile"
          className="max-h-[calc(100dvh-60px)] overflow-y-auto overscroll-contain border-t border-line bg-[rgba(6,8,13,0.97)] px-5 pb-6 pt-3 backdrop-blur-xl lg:hidden"
        >
          <ul>
            {items.map((n) => (
              <li key={n.href}>
                <a
                  href={to(n.href)}
                  onClick={() => setOpen(false)}
                  className="mono-label flex min-h-12 items-center text-muted hover:text-current"
                >
                  {n.label}
                </a>
              </li>
            ))}
            {whatsapp.href && (
              <li>
                <a
                  href={whatsapp.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="mono-label flex min-h-12 items-center text-muted hover:text-current"
                >
                  {whatsapp.label}<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            )}
            <li><SoundSwitch withLabel /></li>
            <li className="pt-4">
              <MagneticButton href={booking} external onClick={() => setOpen(false)}>
                Book a call
              </MagneticButton>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
