// How often the app writes to someone that they were added, so that adding, removing and
// adding again cannot flood an address. Kept in memory: it starts over when the app does,
// and each process of the app counts for itself. No imports, so that it can be tested alone.

const DAY = 24 * 60 * 60 * 1000;

export interface NoteAbout {
  /** The person who added. */
  from: string;
  /** The address written to. */
  to: string;
  workspace: string;
}

/** Returns whether a note may go now, and counts it if so. */
export function noteLimits(now: () => number = Date.now) {
  const sent = new Map<string, number[]>();
  const recent = (key: string, time: number) => (sent.get(key) ?? []).filter((at) => time - at < DAY);
  let swept = now();

  return ({ from, to, workspace }: NoteAbout): boolean => {
    const time = now();
    // What is older than a day counts for nothing, and is let go.
    if (time - swept >= DAY) {
      for (const [key, times] of sent) if (times.every((at) => time - at >= DAY)) sent.delete(key);
      swept = time;
    }
    const limits: [string, number][] = [
      [`about ${workspace} ${to}`, 1],
      [`to ${to}`, 5],
      [`from ${from}`, 50],
    ];
    const counted = limits.map(([key, most]) => ({ key, most, times: recent(key, time) }));
    if (counted.some(({ most, times }) => times.length >= most)) return false;
    for (const { key, times } of counted) sent.set(key, [...times, time]);
    return true;
  };
}
