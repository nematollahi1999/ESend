/** An address of the server's, for one workspace. Without one the server takes the first. */
export const scoped = (path: string, workspace: string) =>
  workspace ? `${path}${path.includes('?') ? '&' : '?'}workspace=${encodeURIComponent(workspace)}` : path;

let unreachable = 'The server does not answer.';
/** What to say when there is no answer at all, which only the host knows. */
export const whenUnreachable = (message: string) => (unreachable = message);

/** What the server said no to. The message is written to be shown. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function ask<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error(unreachable);
  }
  // Something in front of the server may answer in words of its own.
  const answer = (await response.json().catch(() => undefined)) as (T & { error?: string }) | undefined;
  if (!response.ok || !answer) throw new ApiError(response.status, answer?.error ?? `The server answered ${response.status}.`);
  return answer;
}

/** The builder's server. */
export const api = <T>(method: string, path: string, body?: unknown): Promise<T> =>
  ask<T>(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** Sends a file as it is. */
export const upload = <T>(path: string, file: File): Promise<T> =>
  ask<T>(path, { method: 'POST', headers: { 'content-type': file.type }, body: file });
