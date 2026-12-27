import type { ReactNode } from 'react';

/** Glass panel. The pointer tilt is one shared listener in Effects.tsx. */
export default function GlassCard({
  children, className = '', tilt = true,
}: { children: ReactNode; className?: string; tilt?: boolean }) {
  return <div data-tilt={tilt || undefined} className={`glass p-6 sm:p-8 ${className}`}>{children}</div>;
}
