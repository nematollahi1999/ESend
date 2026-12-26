/** An address of the server's, for one workspace. Without one the server takes the first. */
export const scoped = (path: string, workspace: string) =>
  workspace ? `${path}${path.includes('?') ? '&' : '?'}workspace=${encodeURIComponent(workspace)}` : path;

let unreachable = 'The server does not answer.';
/** What to say when there is no answer at all, which only the host knows. */
export const whenUnreachable = (message: string) => (unreachable = message);

/** The builder's server. Its errors are written to be shown to the person. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(unreachable);
  }
  const answer = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(answer.error ?? `The server answered ${response.status}.`);
  return answer;
}
