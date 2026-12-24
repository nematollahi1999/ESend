// Builds the editor's page in memory. Only these two files are ever served.
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

export interface Bundle {
  js: string;
  css: string;
}

export async function bundle(): Promise<Bundle> {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const result = await build({
    root,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    mode: 'production',
    plugins: [svelte({ configFile: false, compilerOptions: { dev: false } })],
    build: {
      write: false,
      cssCodeSplit: false,
      modulePreload: false,
      rolldownOptions: {
        input: `${root}main.ts`,
        output: { entryFileNames: 'app.js', assetFileNames: 'app[extname]', codeSplitting: false },
      },
    },
  });
  const files = (Array.isArray(result) ? result : [result]).flatMap((r) => ('output' in r ? r.output : []));
  const script = files.find((f) => f.type === 'chunk' && f.isEntry);
  const style = files.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
  if (script?.type !== 'chunk') throw new Error('The builder page could not be built.');
  return { js: script.code, css: style?.type === 'asset' ? String(style.source) : '' };
}
