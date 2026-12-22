export const metadata = { title: 'Page not found' };

/** GitHub Pages shows this for every address without a file, inside the apps too. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p>
        <a className="underline" href="/">
          Go to the home page
        </a>
      </p>
      {/* Sends people back into TribuQ when the address belongs to it. */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
      <script src="/tribuq/404.js" />
    </main>
  );
}
