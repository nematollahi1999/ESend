// The renderer, with the blocks and the email engine built into it.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte({ configFile: false, compilerOptions: { dev: false } })],
  publicDir: false,
  // The blocks are Svelte sources, and are built in like the renderer's own.
  ssr: { noExternal: [/^@mail\//] },
  build: {
    ssr: 'src/renderer/main.ts',
    outDir: 'dist/renderer',
    emptyOutDir: true,
    sourcemap: true,
  },
});
