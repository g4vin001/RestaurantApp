type SubscriptionStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED";
type ConnectionState = "connecting" | "subscribed" | "error";
type CloseSubscription = () => Promise<unknown>;

/** Give the SDK a chance to rejoin itself before replacing a failed channel. */
const RETRY_DELAYS = [5_000, 10_000, 20_000, 30_000];
const JOIN_DEADLINE = 20_000;

export function createReconnectingSubscription({ connect, onState, onInvalidation }: {
  connect: (onStatus: (status: SubscriptionStatus) => void, invalidate: () => void) => Promise<CloseSubscription>;
  onState: (state: ConnectionState) => void;
  onInvalidation: () => void;
}) {
  let enabled = false;
  let disposed = false;
  let revision = 0;
  let pending = false;
  let running = false;
  let retryIndex = 0;
  let close: CloseSubscription | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let join: ReturnType<typeof setTimeout> | undefined;

  const clearTimers = () => {
    clearTimeout(retry);
    clearTimeout(join);
    retry = undefined;
    join = undefined;
  };

  const restart = () => {
    if (!enabled || disposed) return;
    clearTimers();
    revision++;
    pending = true;
    onState("connecting");
    void drain();
  };

  const scheduleRetry = () => {
    if (!enabled || disposed || retry !== undefined) return;
    const delay = RETRY_DELAYS[Math.min(retryIndex++, RETRY_DELAYS.length - 1)];
    retry = setTimeout(restart, delay);
  };

  async function drain() {
    if (running) return;
    running = true;
    try {
      while (pending) {
        pending = false;
        const current = revision;
        // Invalidate callbacks before closing, and wait for teardown before opening again.
        if (close) {
          const previous = close;
          close = undefined;
          try { await previous(); } catch { /* A replacement uses a new transport. */ }
        }
        const isCurrent = () => enabled && !disposed && revision === current;
        if (!isCurrent()) continue;
        const onStatus = (status: SubscriptionStatus) => {
          if (!isCurrent()) return;
          clearTimeout(join);
          join = undefined;
          if (status === "SUBSCRIBED") {
            clearTimers();
            retryIndex = 0;
            onState("subscribed");
          } else {
            onState("error");
            scheduleRetry();
          }
        };
        join = setTimeout(() => onStatus("TIMED_OUT"), JOIN_DEADLINE);
        try {
          close = await connect(onStatus, () => { if (isCurrent()) onInvalidation(); });
        } catch {
          onStatus("CHANNEL_ERROR");
        }
      }
    } finally {
      running = false;
    }
  }

  const pause = () => {
    enabled = false;
    clearTimers();
    revision++;
    pending = true;
    void drain();
  };

  return {
    start() {
      if (disposed) return;
      enabled = true;
      retryIndex = 0;
      restart();
    },
    pause,
    dispose() {
      disposed = true;
      pause();
    },
  };
}
