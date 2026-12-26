// What may be written to the application log. Never template data, addresses or keys, and a
// database error carries the values of its query in its message, so messages are left out.
import { randomUUID } from 'node:crypto';

/** Logs where a problem happened and what kind it is, and returns an id to quote. */
export function logProblem(problem: unknown, doing: string): string {
  const id = randomUUID().slice(0, 8);
  const found = problem as { name?: unknown; code?: unknown; cause?: { code?: unknown }; stack?: unknown };
  const kind = [found?.name, found?.code, found?.cause?.code].filter((part) => typeof part === 'string').join(' ');
  // The stack's first lines are the message. Only the places are kept.
  const places = typeof found?.stack === 'string' ? found.stack.split('\n').filter((line) => /^\s+at /.test(line)) : [];
  console.error(`[${id}] ${doing}: ${kind || 'unknown problem'}\n${places.slice(0, 8).join('\n')}`);
  return id;
}
