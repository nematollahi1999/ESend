// The web app never starts a Vite server or compiles anything a person sends: what it was
// built into holds neither, whether imported or copied in.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const build = fileURLToPath(new URL('../build', import.meta.url));
// `client` is what the browser is given. Everything else runs on the server.
const files = readdirSync(build, { recursive: true, encoding: 'utf8' })
  .filter((path) => !path.startsWith('client'))
  .map((path) => join(build, path));

const IMPORTS = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"'\n]+)["']/g;
const COMPILERS = /^(vite|rolldown|esbuild|@sveltejs\/vite-plugin-svelte|svelte\/compiler|@mail\/core\/loader|@mail\/builder\/bundle)(\/|$)/;
const COPIED = /node_modules\/(vite|rolldown|esbuild|@sveltejs\/vite-plugin-svelte)\/|svelte\/src\/compiler\/|packages\/core\/src\/pipeline\/load\.ts|packages\/builder\/src\/bundle\.ts|packages\/cli\//;

describe('the built server', () => {
  it('imports no vite, nor anything else that compiles', () => {
    const scripts = files.filter((path) => path.endsWith('.js'));
    expect(scripts.length).toBeGreaterThan(10);
    const found = scripts.flatMap((path) => {
      const code = readFileSync(path, 'utf8');
      const imported = [...code.matchAll(IMPORTS)].map((match) => match[1]!).filter((name) => COMPILERS.test(name));
      if (code.includes('ssrLoadModule')) imported.push('ssrLoadModule');
      return imported.map((name) => `${relative(build, path)}: ${name}`);
    });
    expect(found).toEqual([]);
  });

  it('has none of them copied into it', () => {
    const maps = files.filter((path) => path.endsWith('.map'));
    const sources = maps.flatMap((path) => (JSON.parse(readFileSync(path, 'utf8')) as { sources: string[] }).sources);
    // The maps do say what went in.
    expect(sources.some((source) => source.includes('packages/core/src/compile.ts'))).toBe(true);
    expect(sources.filter((source) => COPIED.test(source))).toEqual([]);
  });
});
