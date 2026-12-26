import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPLACEABLE, variantProblems } from '@mail/blocks/design/model';
import {
  compile,
  defaultDesignSystem,
  parseWorkspace,
  type Compiled,
  type Diagnostic,
  type DrawOptions,
  type LoadedTemplate,
  type ParsedWorkspace,
  type Variant,
  type DesignSystem,
} from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';

export interface Options {
  /** The repository. */
  root: string;
  /** Templates that several apps share. */
  templatesDir?: string;
  workspacesDir?: string;
  outDir?: string;
  log?: (line: string) => void;
}

export const templatesDir = (options: Options) => resolve(options.root, options.templatesDir ?? 'templates');
export const workspacesDir = (options: Options) => resolve(options.root, options.workspacesDir ?? 'workspaces');

/** A folder is visual when the builder owns it: design.json and no template.svelte. */
export const isVisual = (folder: string) =>
  existsSync(join(folder, 'design.json')) && !existsSync(join(folder, 'template.svelte'));

const folders = (dir: string, holds: string[]) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && holds.some((file) => existsSync(join(dir, entry.name, file))))
        .map((entry) => entry.name)
        .toSorted()
    : [];
const templatesIn = (dir: string) => folders(dir, ['template.svelte', 'design.json']);

export const workspaceIds = (options: Options) => folders(workspacesDir(options), ['workspace.ts']);

/** One app: what its workspace.ts says. */
export interface App {
  id: string;
  name: string;
  settings: ParsedWorkspace;
  designSystem: DesignSystem;
  /** The app's own blocks, from its blocks/ folder. */
  components: NonNullable<DrawOptions['components']>;
  /** The styles the app has saved for blocks. */
  variants: Variant[];
}

export async function openWorkspace(loader: Loader, options: Options, id: string): Promise<App> {
  const known = workspaceIds(options);
  // Only a name that is in the list, so that it can never be a path.
  if (!known.includes(id)) throw new Error(`No workspace called ${id}. There are: ${known.join(', ') || 'none'}.`);
  const directory = join(workspacesDir(options), id);
  const settings = parseWorkspace(await loader.module(join(directory, 'workspace.ts')), id);

  const wrong = variantProblems(settings.variants);
  if (wrong.length) throw new Error(`workspaces/${id}/workspace.ts is not valid. "variants": ${wrong.join(' ')}`);

  const components: App['components'] = {};
  const blocks = join(directory, 'blocks');
  for (const file of existsSync(blocks) ? readdirSync(blocks).filter((f) => f.endsWith('.svelte')) : []) {
    const name = file.slice(0, -'.svelte'.length);
    if (!REPLACEABLE.includes(name)) {
      throw new Error(`workspaces/${id}/blocks/${file}: there is no block called ${name} to replace. There are: ${REPLACEABLE.join(', ')}.`);
    }
    components[name] = (await loader.module(join(blocks, file))) as App['components'][string];
  }
  return { id, name: settings.name, settings, designSystem: settings.designSystem, components, variants: settings.variants };
}

/** A template, and the app it is being built for. Without one it has the plain look. */
export interface Entry {
  name: string;
  folder: string;
  app?: App;
  /** It lives in templates/, so an app that uses it needs a field mapping to export it. */
  shared: boolean;
}

export const ownFolder = (options: Options, workspace: string) => join(workspacesDir(options), workspace, 'templates');

/** An app's templates: its own, and the shared ones it names. */
export function templatesOf(options: Options, app: App): Entry[] {
  const own = templatesIn(ownFolder(options, app.id));
  const shared = templatesIn(templatesDir(options));
  const listed = app.settings.shared.map((name) => {
    if (!shared.includes(name)) throw new Error(`workspaces/${app.id}/workspace.ts shares "${name}", which is not in templates/.`);
    if (own.includes(name)) throw new Error(`${app.id} has its own "${name}" and also shares one. Keep one.`);
    return { name, folder: join(templatesDir(options), name), app, shared: true };
  });
  return [...own.map((name) => ({ name, folder: join(ownFolder(options, app.id), name), app, shared: false })), ...listed].toSorted(
    (a, b) => a.name.localeCompare(b.name),
  );
}

const plain = (options: Options, name: string): Entry => ({ name, folder: join(templatesDir(options), name), shared: true });
const label = (entry: Entry) => (entry.app ? `${entry.app.id}/${entry.name}` : entry.name);

/** Every shared template as it is, and every app's templates in that app's look. */
async function allTemplates(loader: Loader, options: Options, workspace?: string): Promise<Entry[]> {
  const entries = workspace ? [] : templatesIn(templatesDir(options)).map((name) => plain(options, name));
  for (const id of workspace ? [workspace] : workspaceIds(options)) {
    entries.push(...templatesOf(options, await openWorkspace(loader, options, id)));
  }
  return entries;
}

/** The templates named on the command line, as `name` or `workspace/name`, or all of them. */
export async function selectTemplates(loader: Loader, options: Options, names: string[], workspace?: string): Promise<Entry[]> {
  const all = await allTemplates(loader, options, workspace);
  const matches = (wanted: string) => all.filter((entry) => entry.name === wanted || label(entry) === wanted);
  const unknown = names.filter((name) => !matches(name).length);
  if (unknown.length) throw new Error(`No template called ${unknown.join(', ')}. There are: ${all.map(label).join(', ') || 'none'}.`);
  if (!all.length) throw new Error('There are no templates.');
  return names.length ? [...new Set(names.flatMap(matches))] : all;
}

/**
 * The one template a command works on. Without a workspace, a shared template is taken
 * as it is. Only the apps that could have it are read, so a mistake in another
 * workspace file does not get in the way.
 */
export async function selectTemplate(loader: Loader, options: Options, wanted: string, workspace?: string): Promise<Entry> {
  const [prefix, name] = wanted.includes('/') ? wanted.split('/', 2) : [workspace, wanted];
  if (workspace && prefix !== workspace) throw new Error(`${wanted} is not in the workspace ${workspace}.`);
  if (prefix) {
    const found = templatesOf(options, await openWorkspace(loader, options, prefix)).find((entry) => entry.name === name);
    if (!found) throw new Error(`No template called ${name} in ${prefix}.`);
    return found;
  }
  if (templatesIn(templatesDir(options)).includes(wanted)) return plain(options, wanted);
  const owners = workspaceIds(options).filter((id) => templatesIn(ownFolder(options, id)).includes(wanted));
  if (owners.length > 1) throw new Error(`${owners.join(' and ')} each have a "${wanted}". Say which with --workspace.`);
  if (owners.length) return selectTemplate(loader, options, wanted, owners[0]);
  // None: the message lists what there is.
  return (await selectTemplates(loader, options, [wanted]))[0]!;
}

export type Build =
  | { ok: true; template: LoadedTemplate; compiled: Compiled; diagnostics: Diagnostic[] }
  | { ok: false; template?: LoadedTemplate; compiled?: Compiled; diagnostics: Diagnostic[] };

export async function buildTemplate(loader: Loader, entry: Entry): Promise<Build> {
  let template: LoadedTemplate | undefined;
  try {
    template = await loader.load(entry.folder, { components: entry.app?.components, variants: entry.app?.variants });
    const compiled = await compile(template, entry.app?.designSystem ?? defaultDesignSystem);
    const ok = !compiled.diagnostics.some((d) => d.severity === 'error');
    return { ok, template, compiled, diagnostics: compiled.diagnostics };
  } catch (problem) {
    const message = problem instanceof Error ? problem.message : String(problem);
    return { ok: false, template, diagnostics: [{ severity: 'error', code: 'load', message }] };
  }
}

/** Where a command writes what it makes of one template, under the output folder. */
export const outputPath = (entry: Entry) => (entry.app ? [entry.app.id, entry.name] : [entry.name]);
export const entryLabel = label;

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
