import { defineConfig } from 'vite';
import { readFile } from 'node:fs/promises';
import { bake } from './tools/bake.mjs';
import { twin } from './tools/twin.mjs';

// The finished surfaces of all three (src/girl/shapes.js): worked out on all cores when a shape changed, else only handed over.
const shapes = {
  name: 'shapes',
  configureServer(server) {
    bake().catch(() => {});
    server.watcher.on('change', (f) => /[\\/]src[\\/]girl[\\/]/.test(f) && bake().catch(() => {}));
    server.middlewares.use('/shapes.bin', async (req, res) => {
      try {
        const file = await readFile(await bake());
        res.setHeader('content-type', 'application/octet-stream');
        res.end(file);
      } catch (e) {
        console.error('[shapes]', e.message);
        res.statusCode = 404;
        res.end();
      }
    });
  },
  async generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'shapes.bin', source: await readFile(await bake()) });
  },
};

export default defineConfig({
  base: './',
  plugins: [twin, shapes],
  server: { watch: { ignored: ['**/shots/**', '**/dist/**', '**/tools/**'] } },
  build: { target: 'esnext', chunkSizeWarningLimit: 2000 },
});
