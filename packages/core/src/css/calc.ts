// Works out calc() at build time, because many email clients ignore it.
import { findCall, round } from './syntax.ts';

export const ROOT_FONT_SIZE = 16;

interface Quantity {
  n: number;
  unit: string;
}

class Unsolvable extends Error {}

export function evaluateCalc(value: string): string {
  let out = value;
  for (;;) {
    const call = findCall(out, 'calc');
    if (!call) return out;
    let result: string;
    try {
      result = format(solve(call.inner));
    } catch (problem) {
      // Mixed units such as calc(100% - 4px) stay as they are and fail the checks.
      if (problem instanceof Unsolvable) return out;
      throw problem;
    }
    out = out.slice(0, call.start) + result + out.slice(call.end);
  }
}

export function remToPx(value: string): string {
  return value.replace(/(-?(?:\d+\.?\d*|\.\d+))rem(?![\w-])/g, (_, n) => `${round(Number(n) * ROOT_FONT_SIZE)}px`);
}

function format({ n, unit }: Quantity): string {
  if (!Number.isFinite(n)) return `${n < 0 ? -9999 : 9999}${unit}`;
  return `${round(n)}${unit}`;
}

function solve(expression: string): Quantity {
  const tokens = expression.match(/calc|infinity|(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?(?:[a-z]+|%)?|[-+*/()]/gi) ?? [];
  if (tokens.join('') !== expression.replace(/\s/g, '')) throw new Unsolvable();
  let at = 0;
  const peek = () => tokens[at];
  const next = () => tokens[at++];

  const sum = (): Quantity => {
    let left = product();
    while (peek() === '+' || peek() === '-') {
      const sign = next() === '+' ? 1 : -1;
      const right = product();
      if (left.unit !== right.unit) throw new Unsolvable();
      left = { n: left.n + sign * right.n, unit: left.unit };
    }
    return left;
  };

  const product = (): Quantity => {
    let left = factor();
    while (peek() === '*' || peek() === '/') {
      const operator = next();
      const right = factor();
      if (operator === '*') {
        if (left.unit && right.unit) throw new Unsolvable();
        left = { n: left.n * right.n, unit: left.unit || right.unit };
      } else {
        if (right.unit || right.n === 0) throw new Unsolvable();
        left = { n: left.n / right.n, unit: left.unit };
      }
    }
    return left;
  };

  const factor = (): Quantity => {
    const token = next();
    if (token === undefined) throw new Unsolvable();
    if (token === '-') {
      const inner = factor();
      return { n: -inner.n, unit: inner.unit };
    }
    if (token === '+') return factor();
    if (token.toLowerCase() === 'calc') return factor();
    if (token === '(') {
      const inner = sum();
      if (next() !== ')') throw new Unsolvable();
      return inner;
    }
    if (token.toLowerCase() === 'infinity') return { n: Infinity, unit: '' };
    const match = /^([\d.]+(?:e-?\d+)?)([a-z%]*)$/i.exec(token);
    if (!match) throw new Unsolvable();
    const unit = match[2]!.toLowerCase();
    if (unit === 'rem') return { n: Number(match[1]) * ROOT_FONT_SIZE, unit: 'px' };
    return { n: Number(match[1]), unit };
  };

  const result = sum();
  if (at !== tokens.length) throw new Unsolvable();
  return result;
}
