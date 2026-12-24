import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ExportError, exportFilled, exportTemplate, FillError, parseWorkspace, type Language, type Loader } from '@mail/core';
import { buildTemplate, report, selectTemplates, withLoader, type Options } from '../project.ts';

export const TARGETS = ['handlebars', 'liquid', 'html'];

export interface ExportOptions {
  target: string;
  workspace?: string;
  /** A JSON file to fill plain HTML with, in place of sample.json. */
  data?: string;
}

/** Writes one template for one target to dist/exports/. Returns the exit code. */
export async function exportCommand(options: Options, name: string, wanted: ExportOptions): Promise<number> {
  const { target, workspace, data } = wanted;
  if (target === 'whmcs') {
    throw new Error('The WHMCS export is not available yet. It waits for the Phase 0 answers: see spikes/whmcs/CHECKLIST.md.');
  }
  if (!TARGETS.includes(target)) throw new Error(`--target must be one of ${TARGETS.join(', ')}.`);
  if (target === 'html' && workspace) throw new Error('--workspace maps field names, so it has no use with --target html.');
  if (target !== 'html' && data) throw new Error('--data only applies to --target html.');
  const [selected] = selectTemplates(options, [name]);

  return withLoader(options.root, async (loader) => (await writeExport(loader, options, selected!, wanted)).code);
}

/** The work of `export`, for a caller that already has a loader and a checked name. */
export async function writeExport(loader: Loader, options: Options, selected: string, wanted: ExportOptions) {
  const log = options.log ?? console.log;
  const { target, workspace, data } = wanted;
  const mappings = workspace ? await loadWorkspace(loader, options, workspace) : undefined;
  const directory = join(resolve(options.root, options.outDir ?? 'dist'), 'exports', workspace ?? 'default', selected, target);
  // Never leave an old export behind for one that now fails.
  rmSync(directory, { recursive: true, force: true });

  const result = await buildTemplate(loader, options, selected);
  report(log, selected, result.diagnostics);
  if (!result.ok) {
    log(`✗ ${selected} was not exported because it does not build`);
    return { code: 1, directory };
  }
  try {
    const exported =
      target === 'html'
        ? exportFilled(result.compiled, data ? readData(resolve(options.root, data)) : result.template.sample)
        : exportTemplate(result.compiled, {
            language: target as Language,
            // With a workspace, a template it has no mapping for is missing every field.
            mapping: mappings && (mappings[selected]?.[target as 'handlebars' | 'liquid'] ?? {}),
          });
    for (const warning of 'warnings' in exported ? (exported.warnings as string[]) : []) {
      log(`  warning ${selected}: ${warning}`);
    }
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'email.html'), exported.html);
    writeFileSync(join(directory, 'email.txt'), `${exported.text}\n`);
    writeFileSync(join(directory, 'subject.txt'), exported.subject);
    writeFileSync(join(directory, 'preview.txt'), exported.preview);
    log(`✓ ${selected} → ${directory}`);
    return { code: 0, directory };
  } catch (problem) {
    // Both of these name fields only, never the data.
    if (!(problem instanceof ExportError) && !(problem instanceof FillError)) throw problem;
    log(`  error   ${selected}: ${problem.message}`);
    log(`✗ ${selected} was not exported`);
    return { code: 1, directory };
  }
}

/** The parser's own message quotes the file, which may hold customer data. */
function readData(path: string): unknown {
  const text = readFileSync(path, 'utf8');
  try {
    return JSON.parse(text);
  } catch {
    // eslint-disable-next-line preserve-caught-error -- the cause would carry the data.
    throw new Error('The --data file is not valid JSON.');
  }
}

async function loadWorkspace(loader: Loader, options: Options, name: string) {
  const root = resolve(options.root, options.workspacesDir ?? 'workspaces');
  const known = existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory() && existsSync(join(root, e.name, 'workspace.ts')))
        .map((e) => e.name)
    : [];
  if (!known.includes(name)) throw new Error(`No workspace called ${name}. There are: ${known.join(', ') || 'none'}.`);
  return parseWorkspace(await loader.module(join(root, name, 'workspace.ts')), name).mappings;
}
