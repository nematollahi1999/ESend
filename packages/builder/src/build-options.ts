// How the builder is compiled, by the web app's build and by the command line's server.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export const plugins = () => [tailwindcss(), svelte({ configFile: false, compilerOptions: { dev: false } })];

/** Where the shadcn-svelte components import each other from. */
export const alias = { $lib: fileURLToPath(new URL('./lib', import.meta.url)) };

export const build = {
  cssCodeSplit: false,
  modulePreload: false,
  // The security policy refuses a font written into the stylesheet as data.
  assetsInlineLimit: 0,
} as const;

/** One script, one stylesheet, and the fonts under their own names. */
export const output = {
  entryFileNames: 'app.js',
  assetFileNames: (asset: { names: string[] }) => (asset.names[0]?.endsWith('.css') ? 'app.css' : '[name][extname]'),
  codeSplitting: false,
};
