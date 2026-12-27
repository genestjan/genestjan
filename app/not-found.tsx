import type { Metadata } from 'next';
import { missing } from '@/lib/content';

export const metadata: Metadata = {
  title: missing.title,
  robots: { index: false, follow: true },
  // Without this the page would claim to be the home page.
  alternates: {},
};

/** GitHub Pages shows this for every address without a file, inside the apps too. */
export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-semibold">{missing.title}</h1>
      <p>{missing.body}</p>
      <ul className="flex flex-wrap justify-center gap-x-6">
        {missing.links.map((l) => (
          <li key={l.href}>
            <a className="inline-flex min-h-11 items-center underline" href={l.href}>{l.label}</a>
          </li>
        ))}
      </ul>
      {/* Sends people back into TribuQ when the address belongs to it. */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
      <script src="/tribuq/404.js" />
    </main>
  );
}
