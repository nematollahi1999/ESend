import { describe, expect, it } from 'vitest';
import { toPlainText } from '../src/pipeline/text.ts';

describe('the blanks at the ends of lines in plain text', () => {
  const blanks = '\u00a0'.repeat(100_000);

  it('are removed, and those inside a line stay', () => {
    expect(toPlainText(`<p>\u00a0 one\u00a0\u00a0two \u00a0</p><p>\u00a0three\u00a0</p>`)).toBe('one\u00a0\u00a0two\n\nthree');
  });

  // The web app draws everyone's emails on one thread, and typed text can hold any number
  // of blanks that do not break, which a table then puts side by side.
  it('take a time that grows with their number, not with its square', () => {
    const started = performance.now();
    expect(toPlainText(`<p>one${blanks}two${blanks}</p>`)).toBe(`one${blanks}two`);
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});
