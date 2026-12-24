import { footer, services, site } from '@/lib/content';

const link = 'mono-label inline-flex min-h-11 items-center text-muted hover:text-current sm:min-h-0 sm:py-1';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-ink py-12">
      <div className="mx-auto max-w-content px-5 sm:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <img src="/logo-128.webp" alt="" width={44} height={44} loading="lazy" className="h-10 w-10 object-contain" />
            <div>
              <p className="font-display text-sm text-paper">{site.name}</p>
              <p className="mono-label mt-1 text-muted">{site.location}</p>
            </div>
          </div>

          <nav id="site-links" aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {footer.nav.map((n) => (
                <li key={n.label}><a href={n.href} className={link}>{n.label}</a></li>
              ))}
            </ul>
          </nav>

          <ul className="flex gap-5">
            <li>
              <a href={site.linkedin} target="_blank" rel="noopener noreferrer" className={link}>
                LinkedIn<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          </ul>
        </div>

        <nav aria-label="Services" className="mt-10 border-t border-line pt-6">
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {services.items.map((s) => (
              <li key={s.slug}><a href={`/services/${s.slug}/`} className={link}>{s.title}</a></li>
            ))}
          </ul>
        </nav>

        <p className="mono-label mt-10 text-muted">{footer.tagline}</p>
        <p className="mt-3 text-xs text-muted">{footer.copyright}</p>
      </div>
    </footer>
  );
}
