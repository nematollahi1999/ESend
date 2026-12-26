import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter(),
      csp: {
        directives: {
          'default-src': ['self'],
          'script-src': ['self'],
          // The email preview is a frame of this page, with its styles written inline.
          'style-src': ['self', 'unsafe-inline'],
          'img-src': ['self', 'https:', 'data:'],
          'frame-src': ['self'],
          'base-uri': ['none'],
          'form-action': ['self'],
          'frame-ancestors': ['none'],
        },
      },
    }),
  ],
  // The blocks are Svelte sources, and are built into the app like its own.
  ssr: { noExternal: [/^@mail\//] },
  server: { port: 3040, strictPort: true },
  preview: { port: 3040, strictPort: true },
});
