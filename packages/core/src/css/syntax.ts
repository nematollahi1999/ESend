// Small helpers for reading CSS values.

/** The first `name(...)` call at or after `from`, with its brackets balanced. */
export function findCall(value: string, name: string, from = 0) {
  const pattern = new RegExp(`(?<![\\w-])${name}\\(`, 'gi');
  pattern.lastIndex = from;
  const match = pattern.exec(value);
  if (!match) return undefined;
  const open = match.index + match[0].length;
  let depth = 1;
  for (let i = open; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ')' && --depth === 0) {
      return { start: match.index, end: i + 1, inner: value.slice(open, i) };
    }
  }
  return undefined;
}

/** Splits on a separator that is not inside brackets. */
export function splitTopLevel(value: string, separator: ',' | ' '): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of value) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === separator && depth === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  parts.push(current);
  const trimmed = parts.map((p) => p.trim());
  return separator === ' ' ? trimmed.filter(Boolean) : trimmed;
}

export const round = (n: number, places = 4) => Number(n.toFixed(places));
