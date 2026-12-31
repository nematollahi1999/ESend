// Builds the editor's page in memory. Only these files are ever served.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import * as options from './build-options.ts';

export interface Bundle {
  js: string;
  css: string;
  /** The fonts the stylesheet names, by file name. */
  fonts: Map<string, Uint8Array>;
}

export async function bundle(): Promise<Bundle> {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const result = await build({
    root,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    mode: 'production',
    plugins: options.plugins(),
    resolve: { alias: options.alias },
    build: {
      ...options.build,
      write: false,
      rolldownOptions: { input: `${root}main.ts`, output: options.output },
    },
  });
  const files = (Array.isArray(result) ? result : [result]).flatMap((r) => ('output' in r ? r.output : []));
  const script = files.find((f) => f.type === 'chunk' && f.isEntry);
  const style = files.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
  if (script?.type !== 'chunk') throw new Error('The builder page could not be built.');
  const fonts = new Map<string, Uint8Array>();
  for (const file of files) {
    if (file.type === 'asset' && file.fileName.endsWith('.woff2') && typeof file.source !== 'string') fonts.set(file.fileName, file.source);
  }
  return { js: script.code, css: style?.type === 'asset' ? String(style.source) : '', fonts };
}
