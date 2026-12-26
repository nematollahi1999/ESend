import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { latestOnly } from '../src/design/latest.ts';
import { createQueue } from '../src/queue.ts';

/** Answers that are given by hand. */
function deferred<I>() {
  const asked: { input: I; answer: (value: string) => void; refuse: (problem: Error) => void }[] = [];
  const send = (input: I) =>
    new Promise<string>((answer, refuse) => void asked.push({ input, answer, refuse }));
  return { asked, send };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the preview asks', () => {
  it('once after typing stops, with what was typed last', async () => {
    const { asked, send } = deferred<number>();
    const got: string[] = [];
    const preview = latestOnly(send, ({ output }) => output && got.push(output), 200);
    preview.ask(1);
    await vi.advanceTimersByTimeAsync(100);
    preview.ask(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(asked.map((a) => a.input)).toEqual([2]);
    asked[0]!.answer('two');
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual(['two']);
  });

  it('one at a time, and drops an answer that is out of date', async () => {
    const { asked, send } = deferred<number>();
    const got: string[] = [];
    const preview = latestOnly(send, ({ output }) => output && got.push(output), 200);
    preview.ask(1);
    await vi.advanceTimersByTimeAsync(200);
    preview.ask(2);
    await vi.advanceTimersByTimeAsync(500);
    expect(asked).toHaveLength(1);
    asked[0]!.answer('one');
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual([]);
    expect(asked.map((a) => a.input)).toEqual([1, 2]);
    asked[1]!.answer('two');
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual(['two']);
  });

  it('nothing more once stopped, and passes a failure on', async () => {
    const { asked, send } = deferred<number>();
    const got: unknown[] = [];
    const preview = latestOnly(send, (answer) => got.push(answer), 200);
    preview.ask(1);
    await vi.advanceTimersByTimeAsync(200);
    asked[0]!.refuse(new Error('no'));
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual([{ error: new Error('no') }]);
    preview.ask(2);
    preview.stop();
    await vi.advanceTimersByTimeAsync(500);
    expect(asked).toHaveLength(1);
  });
});

describe('the drawing queue', () => {
  it('runs one task at a time, in order, and goes on after a failure', async () => {
    const { asked, send } = deferred<number>();
    const queue = createQueue();
    const results: string[] = [];
    for (const n of [1, 2, 3]) queue(() => send(n)).then((v) => results.push(v), (p: Error) => results.push(p.message));
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveLength(1);
    asked[0]!.refuse(new Error('bad'));
    await vi.advanceTimersByTimeAsync(0);
    asked[1]!.answer('two');
    await vi.advanceTimersByTimeAsync(0);
    asked[2]!.answer('three');
    await vi.advanceTimersByTimeAsync(0);
    expect(results).toEqual(['bad', 'two', 'three']);
  });

  it('does not start a task that is no longer wanted', async () => {
    const { asked, send } = deferred<number>();
    const queue = createQueue();
    const gone = new AbortController();
    void queue(() => send(1));
    const second = queue(() => send(2), gone.signal);
    const refused = expect(second).rejects.toThrow();
    gone.abort();
    await vi.advanceTimersByTimeAsync(0);
    asked[0]!.answer('one');
    await vi.advanceTimersByTimeAsync(0);
    await refused;
    expect(asked).toHaveLength(1);
  });

  it('asks again when the server says it is too busy', async () => {
    const queue = createQueue();
    let tries = 0;
    const answer = queue(async () => {
      if (++tries < 3) throw Object.assign(new Error('Too much at once.'), { status: 429 });
      return 'drawn';
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(answer).resolves.toBe('drawn');
    expect(tries).toBe(3);
  });
});
