import type { ReactNode } from 'react';

/**
 * Fade and rise as a block scrolls into view.
 *
 * Plain markup: components/ui/Effects.tsx hides only the blocks that are still
 * below the screen once scripts are running. If scripts are slow, blocked or
 * the page is printed, every word is simply there.
 */
export default function Reveal({
  children, delay = 0, className = '',
}: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <div className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}
