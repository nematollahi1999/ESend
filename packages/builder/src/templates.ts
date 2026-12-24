/** A template as the dashboard lists it. */
export interface Summary {
  name: string;
  visual: boolean;
  /** It is in templates/, and other workspaces can use it too. */
  shared: boolean;
  /** Fields are written {like.this}. Null if the template cannot be read. */
  subject: string | null;
  updated: string;
}

export interface Workspace {
  id: string;
  name: string;
}

export interface StartingPoint {
  id: string;
  label: string;
  about?: string;
  design: object;
  sample: object;
}

export interface TemplateList {
  workspace: Workspace;
  workspaces: Workspace[];
  templates: Summary[];
  starters: StartingPoint[];
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];

export function ago(time: string, now = Date.now()): string {
  const seconds = (new Date(time).getTime() - now) / 1000;
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}
