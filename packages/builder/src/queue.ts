// One account may have only so many emails being drawn at a time, so the pictures of
// templates, starting points and sections are asked for one after another.

/** Runs tasks one at a time, in the order they are given. */
export function createQueue() {
  let tail: Promise<unknown> = Promise.resolve();

  return <T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    const next = tail.then(async () => {
      for (let tries = 1; ; tries++) {
        // What nobody is waiting for any more is not started.
        signal?.throwIfAborted();
        try {
          return await task();
        } catch (problem) {
          // Something else of this account is being drawn, such as the preview.
          if ((problem as { status?: number }).status !== 429 || tries > 4) throw problem;
          await new Promise((resolve) => setTimeout(resolve, 600 * tries));
        }
      }
    });
    tail = next.catch(() => {});
    return next;
  };
}

/** The queue every picture of an email goes through. */
export const drawing = createQueue();
