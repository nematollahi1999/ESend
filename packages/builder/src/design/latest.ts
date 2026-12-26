// How a live preview asks: after a pause, one request at a time, and an answer to a
// question that has since changed is thrown away.

export interface Answer<O> {
  output?: O;
  error?: Error;
}

export function latestOnly<I, O>(send: (input: I) => Promise<O>, done: (answer: Answer<O>) => void, delay = 250) {
  let input: I;
  let wanted = 0;
  let sent = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let stopped = false;

  async function go() {
    if (busy || stopped || timer !== undefined || sent === wanted) return;
    busy = true;
    const asked = (sent = wanted);
    const fresh = () => !stopped && asked === wanted;
    try {
      const output = await send(input);
      if (fresh()) done({ output });
    } catch (error) {
      if (fresh()) done({ error: error as Error });
    }
    busy = false;
    void go();
  }

  return {
    ask(next: I) {
      input = next;
      wanted++;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        void go();
      }, delay);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
