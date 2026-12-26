// The renderer: a private service that only the server reaches, on this computer alone. It
// has no database and no secrets, and nothing it is sent is ever written to a log.
import { createServer } from 'node:http';
import { DesignSystemError, questions, refusal, Refused } from './renderer.ts';

/** A design and its sample data are at most 1 MB each way, a design system far less. */
const LIMIT = 3_000_000;
const host = '127.0.0.1';
const port = Number(process.env.RENDERER_PORT || 3041);
/** A web page can point a name of its own at this computer, and would then be let read the answers. */
const names = new Set([`${host}:${port}`, `localhost:${port}`]);

/** What kind of fault it was and where, never its message: that can hold what was sent. */
function log(problem: unknown): void {
  const found = problem as { name?: unknown; stack?: unknown };
  const places = typeof found?.stack === 'string' ? found.stack.split('\n').filter((line) => /^\s+at /.test(line)) : [];
  console.error(`renderer: ${typeof found?.name === 'string' ? found.name : 'unknown problem'}\n${places.slice(0, 8).join('\n')}`);
}

const server = createServer((request, response) => {
  const answer = (status: number, value: unknown) => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify(value));
  };
  const ask = request.method === 'POST' && Object.hasOwn(questions, request.url ?? '') ? questions[request.url!] : undefined;
  // A page in a browser cannot send this kind of body here without asking first.
  if (!ask || !names.has(request.headers.host ?? '') || request.headers['content-type'] !== 'application/json') return answer(404, { error: 'There is no such question.' });

  const parts: Buffer[] = [];
  let length = 0;
  request.on('data', (part: Buffer) => {
    length += part.length;
    if (length <= LIMIT) parts.push(part);
  });
  request.on('end', async () => {
    try {
      if (length > LIMIT) throw new Refused(413, 'That is too large.');
      answer(200, await ask(JSON.parse(Buffer.concat(parts).toString('utf8'))));
    } catch (problem) {
      if (problem instanceof Refused) return answer(problem.status, { error: refusal(problem) });
      // It names the value that is wrong.
      if (problem instanceof DesignSystemError) return answer(400, { error: refusal(problem) });
      log(problem);
      answer(500, { error: 'The email could not be drawn.' });
    }
  });
});

server.listen(port, host, () => console.log(`Renderer listening on http://${host}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close(() => process.exit(0)));
