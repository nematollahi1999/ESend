// PRD Milestone 4: the render API answers within 300 ms for 95% of requests, with a
// receipt of 20 items, on this computer. Previews are drawn beside it, because the renderer
// that fills also draws them.
import { expect, it } from 'vitest';
import { at, call, makeKey, open, publish, shop } from './publishing-helpers.ts';

const REQUESTS = 400;
const AT_ONCE = 10;

it('answers within 300 ms for 95% of requests, while previews are drawn', async () => {
  const { person, workspace } = await shop('load');
  const key = await makeKey(person, workspace);
  const draft = await open(person, workspace);
  await publish(person, workspace);
  const items = Array.from({ length: 20 }, (_, n) => ({ description: `Hosting plan number ${n + 1}`, amount: `$${n + 1}.00` }));
  const data = { ...draft.sample, items };

  const finished = new AbortController();
  let drawn = 0;
  const previews = (async () => {
    while (!finished.signal.aborted) {
      expect((await person.json('POST', at(workspace, '/api/render'), { name: 'receipt', ...draft })).status).toBe(200);
      drawn++;
    }
  })();

  const times: number[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (next < REQUESTS) {
        next++;
        const begun = performance.now();
        const response = await call(key, 'templates/receipt/render', { data });
        const answer = (await response.json()) as { html: string };
        times.push(performance.now() - begun);
        expect(response.status).toBe(200);
        expect(answer.html).toContain('Hosting plan number 20');
      }
    }),
  );
  finished.abort();
  await previews;

  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)]!;
  console.log(`render API: ${times.length} requests, ${AT_ONCE} at once, median ${times[times.length >> 1]!.toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, ${drawn} previews drawn beside it`);
  // The target is for this computer. A shared CI machine says nothing about it, so there only
  // the answers are checked.
  if (!process.env.CI) expect(p95).toBeLessThan(300);
}, 120_000);
