/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { VitePWA } from 'vite-plugin-pwa';
import { cspPlugin } from './scripts/csp.mjs';

// Web build is served from genestjanramirez.com/bikemoko/.
// "app" mode (Android APK and Windows EXE) loads from the file system, so it needs a relative base.
export default defineConfig(({ mode }) => ({
  base: mode === 'app' ? './' : process.env.BIKEMOKO_BASE ?? '/bikemoko/',
  plugins: [
    react(),
    cspPlugin(mode),
    // Offline app shell for the web build only. The Android and Windows builds ("app" mode) already ship their files inside the app.
    ...(mode === 'app' || process.env.VITEST
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'auto',
            manifest: false, // public/manifest.webmanifest already exists and is linked from index.html
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
              navigateFallback: 'index.html',
              cleanupOutdatedCaches: true,
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
            },
          }),
        ]),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
