import type { ReactNode } from 'react';

/**
 * Solid or ghost button. The magnetic pull is one shared listener in
 * Effects.tsx, so this stays plain markup.
 */
export default function MagneticButton({
  children, href, variant = 'solid', className = '', onClick, type, external = false, disabled = false,
}: {
  children: ReactNode; href?: string; variant?: 'solid' | 'ghost';
  className?: string; onClick?: () => void; type?: 'button' | 'submit';
  /** Booking links go off-site, so they open in a new tab with rel guards. */
  external?: boolean;
  disabled?: boolean;
}) {
  const base =
    'inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold tracking-wide transition-colors duration-300 will-change-transform';
  const styles =
    variant === 'solid'
      ? 'bg-signal text-ink hover:bg-[#FFC066] shadow-[0_8px_30px_rgba(255,176,58,0.25)]'
      : 'border border-line text-paper hover:border-current hover:text-current';
  const shared = {
    'data-magnetic': true,
    onClick,
    className: `${base} ${styles} ${className}`,
    style: { transition: 'transform 300ms cubic-bezier(0.22,1,0.36,1), background-color 300ms' },
  };

  if (href) {
    return (
      <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...shared}>
        {children}
        {external && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
    );
  }
  return (
    <button type={type ?? 'button'} disabled={disabled} {...shared}>
      {children}
    </button>
  );
}
