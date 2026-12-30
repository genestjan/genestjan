import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

export default defineConfig({
  base: '/calisthenics/',
  plugins: [preact()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { port: 5173 },
})
