import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compile, createLoader, defaultTheme, type Compiled, type Diagnostic, type LoadedTemplate, type Loader } from '@mail/core';

export interface Options {
  /** The repository. */
  root: string;
  templatesDir?: string;
  workspacesDir?: string;
  outDir?: string;
  log?: (line: string) => void;
}

export const templatesDir = (options: Options) => resolve(options.root, options.templatesDir ?? 'templates');

/** A folder is visual when the builder owns it: design.json and no template.svelte. */
export const isVisual = (folder: string) =>
  existsSync(join(folder, 'design.json')) && !existsSync(join(folder, 'template.svelte'));

export function listTemplates(options: Options): string[] {
  const dir = templatesDir(options);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && ['template.svelte', 'design.json'].some((file) => existsSync(join(dir, entry.name, file))))
    .map((entry) => entry.name)
    .toSorted();
}

/** The templates named on the command line, or all of them. */
export function selectTemplates(options: Options, names: string[]): string[] {
  const all = listTemplates(options);
  const unknown = names.filter((name) => !all.includes(name));
  if (unknown.length) throw new Error(`No template called ${unknown.join(', ')}. There are: ${all.join(', ') || 'none'}.`);
  if (!all.length) throw new Error(`No templates in ${templatesDir(options)}.`);
  return names.length ? names : all;
}

export type Build =
  | { ok: true; template: LoadedTemplate; compiled: Compiled; diagnostics: Diagnostic[] }
  | { ok: false; template?: LoadedTemplate; compiled?: Compiled; diagnostics: Diagnostic[] };

export async function buildTemplate(loader: Loader, options: Options, name: string): Promise<Build> {
  let template: LoadedTemplate | undefined;
  try {
    template = await loader.load(join(templatesDir(options), name));
    const compiled = await compile(template, defaultTheme);
    const ok = !compiled.diagnostics.some((d) => d.severity === 'error');
    return { ok, template, compiled, diagnostics: compiled.diagnostics };
  } catch (problem) {
    const message = problem instanceof Error ? problem.message : String(problem);
    return { ok: false, template, diagnostics: [{ severity: 'error', code: 'load', message }] };
  }
}

export async function withLoader<T>(root: string, run: (loader: Loader) => Promise<T>): Promise<T> {
  const loader = await createLoader(root);
  try {
    return await run(loader);
  } finally {
    await loader.close();
  }
}

export const report = (log: (line: string) => void, name: string, diagnostics: Diagnostic[]) => {
  for (const d of diagnostics) log(`  ${d.severity === 'error' ? 'error  ' : 'warning'} ${name}: ${d.message}`);
};
