// How often the app will write to someone that they were added.
import { describe, expect, it } from 'vitest';
import { noteLimits } from '../src/lib/server/note-limits.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('the limits on notes to added people', () => {
  const clock = () => {
    let time = 1_000_000;
    return { now: () => time, pass: (ms: number) => (time += ms) };
  };

  it('writes once a day about one workspace', () => {
    const { now, pass } = clock();
    const may = noteLimits(now);
    const note = { from: 'a', to: 'x@example.com', workspace: 'w' };
    expect(may(note)).toBe(true);
    pass(DAY - 1);
    expect(may(note)).toBe(false);
    pass(1);
    expect(may(note)).toBe(true);
  });

  it('writes to one address five times a day at most, whoever adds it', () => {
    const may = noteLimits(clock().now);
    const answers = Array.from({ length: 7 }, (_, i) => may({ from: `p${i}`, to: 'x@example.com', workspace: `w${i}` }));
    expect(answers).toEqual([true, true, true, true, true, false, false]);
  });

  it('lets one person cause 50 notes a day at most, to any addresses', () => {
    const { now, pass } = clock();
    const may = noteLimits(now);
    const note = (i: number) => ({ from: 'a', to: `x${i}@example.com`, workspace: 'w' });
    for (let i = 0; i < 50; i++) expect(may(note(i))).toBe(true);
    expect(may(note(50))).toBe(false);
    expect(may({ ...note(50), from: 'b' })).toBe(true);
    pass(DAY);
    expect(may(note(51))).toBe(true);
  });
});
