/** In the foreground only monotonic time is authoritative. Wall time may fill a known suspension. */
export function startRoundClock(seconds: number, initiallySuspended = false) {
  let budget = seconds * 1000;
  let monoStart = performance.now();
  let wallStart = Date.now();
  let lastWall = wallStart;
  let sleepGap = 0;
  let suspended = initiallySuspended;

  return (nextSuspended = suspended) => {
    const monoNow = performance.now();
    const wallNow = Date.now();
    const running = monoNow - monoStart;
    if (suspended) sleepGap = Math.max(sleepGap, wallNow - wallStart - running);
    const remaining = Math.max(0, budget - running - sleepGap);
    if (nextSuspended !== suspended || (suspended && wallNow < lastWall)) {
      budget = remaining;
      monoStart = monoNow;
      wallStart = wallNow;
      sleepGap = 0;
      suspended = nextSuspended;
    }
    lastWall = wallNow;
    return remaining;
  };
}
