import { useId, useMemo } from 'react';
import { badgeSvg } from './geometry';
import { BRAND } from './brand';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The Bikemoko badge. `animated` gives the gear a gentle tick and the tools a glint (header use). */
export function Badge({ size = 40, text = false, animated = false, className = '' }: { size?: number; text?: boolean; animated?: boolean; className?: string }) {
  const id = 'bm' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const svg = useMemo(() => badgeSvg({ id, text, ring: true, shimmer: animated && text && !reducedMotion() }), [id, text, animated]);
  return (
    <span
      className={`bm-logo inline-block shrink-0 ${animated && !reducedMotion() ? 'bm-alive' : ''} ${className}`}
      style={{ width: size, height: size }}
      aria-label={BRAND.name}
      role="img"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/** Small mark without the wordmark, for tight spots. */
export function Mark({ size = 32 }: { size?: number }) {
  return <Badge size={size} />;
}

/** Header lockup: animated badge plus BIKEMOKO in Bikemoko Amber with a soft shimmer. */
export function Wordmark({ size = 36, sub = true, animated = true }: { size?: number; sub?: boolean; animated?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Badge size={size} animated={animated} />
      <div className="leading-none">
        <div className={`font-logo text-[1.28rem] font-extrabold tracking-[0.01em] text-brand-text ${animated ? 'bm-shine' : ''}`}>BIKEMOKO</div>
        {sub && <div className="mt-1 font-logo text-[8.5px] font-bold uppercase tracking-[0.16em] text-muted">Parts and Accessories</div>}
      </div>
    </div>
  );
}

/** Full-screen welcome animation shown when the app opens. Tap anywhere to skip. */
export function WelcomeIntro({ onDone }: { onDone: () => void }) {
  const id = 'bmintro' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const svg = useMemo(() => badgeSvg({ id, text: true }), [id]);
  const quick = reducedMotion();
  return (
    <div
      className={`bm-intro fixed inset-0 z-[100] grid place-items-center bg-black ${quick ? 'bm-intro-quick' : ''}`}
      onClick={onDone}
      onAnimationEnd={(e) => {
        if (e.animationName === 'bm-intro-out') onDone();
      }}
      role="presentation"
    >
      <div className="bm-intro-stage w-[min(72vw,420px)]" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}
