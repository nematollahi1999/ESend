// The builder's script, styles and fonts, which the server serves.
import { defineConfig } from 'vite';
import * as options from '../../packages/builder/src/build-options.ts';

export default defineConfig({
  base: '/builder/',
  plugins: options.plugins(),
  resolve: { alias: options.alias },
  publicDir: false,
  build: {
    ...options.build,
    outDir: 'dist/builder',
    emptyOutDir: true,
    rolldownOptions: { input: 'src/builder/main.ts', output: options.output },
  },
});
