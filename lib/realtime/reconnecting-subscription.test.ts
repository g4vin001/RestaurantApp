import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createReconnectingSubscription } from "./reconnecting-subscription";

type Connect = Parameters<typeof createReconnectingSubscription>[0]["connect"];

function setup() {
  const channels: { status: Parameters<Connect>[0]; invalidate: () => void; close: Mock<() => Promise<void>> }[] = [];
  const connect = vi.fn<Connect>(async (status, invalidate) => {
    const close = vi.fn(async () => {});
    channels.push({ status, invalidate, close });
    return close;
  });
  const onState = vi.fn();
  const onInvalidation = vi.fn();
  const subscription = createReconnectingSubscription({ connect, onState, onInvalidation });
  return { subscription, connect, channels, onState, onInvalidation };
}

describe("public realtime reconnection", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("replaces a closed channel automatically, ignores old callbacks, and resumes invalidations", async () => {
    const { subscription, connect, channels, onState, onInvalidation } = setup();
    subscription.start();
    channels[0].status("SUBSCRIBED");
    channels[0].status("CLOSED");
    expect(onState).toHaveBeenLastCalledWith("error");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connect).toHaveBeenCalledTimes(2);
    expect(channels[0].close).toHaveBeenCalledOnce();
    channels[0].status("SUBSCRIBED");
    channels[0].invalidate();
    expect(onState).toHaveBeenLastCalledWith("connecting");
    expect(onInvalidation).not.toHaveBeenCalled();
    channels[1].status("SUBSCRIBED");
    channels[1].invalidate();
    expect(onState).toHaveBeenLastCalledWith("subscribed");
    expect(onInvalidation).toHaveBeenCalledOnce();
    subscription.dispose();
  });

  it("lets an SDK rejoin cancel replacement and resets the retry delay", async () => {
    const { subscription, connect, channels } = setup();
    subscription.start();
    channels[0].status("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(1_000);
    channels[0].status("SUBSCRIBED");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(connect).toHaveBeenCalledOnce();
    channels[0].status("TIMED_OUT");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connect).toHaveBeenCalledTimes(2);
    subscription.dispose();
  });

  it("backs off after rejected initialization and caps repeated retries", async () => {
    const { subscription, connect } = setup();
    connect.mockRejectedValue(new Error("initialization failed"));
    subscription.start();
    await vi.advanceTimersByTimeAsync(0);
    for (const [index, delay] of [5_000, 10_000, 20_000, 30_000, 30_000].entries()) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(connect).toHaveBeenCalledTimes(index + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(connect).toHaveBeenCalledTimes(index + 2);
    }
    subscription.dispose();
  });

  it("recovers a join that never reports a status", async () => {
    const { subscription, connect, onState } = setup();
    subscription.start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onState).toHaveBeenLastCalledWith("error");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connect).toHaveBeenCalledTimes(2);
    subscription.dispose();
  });

  it("does not open another channel until asynchronous teardown completes", async () => {
    const { subscription, connect, channels } = setup();
    subscription.start();
    await vi.advanceTimersByTimeAsync(0);
    let finishClose!: () => void;
    channels[0].close.mockImplementationOnce(() => new Promise<void>((resolve) => { finishClose = resolve; }));
    subscription.start();
    subscription.start();
    expect(connect).toHaveBeenCalledOnce();
    finishClose();
    await vi.advanceTimersByTimeAsync(0);
    expect(connect).toHaveBeenCalledTimes(2);
    subscription.dispose();
  });

  it("pauses retries offline, resumes when requested, and cleans up after disposal", async () => {
    const { subscription, connect, channels, onState } = setup();
    subscription.start();
    channels[0].status("CHANNEL_ERROR");
    subscription.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(connect).toHaveBeenCalledOnce();
    expect(channels[0].close).toHaveBeenCalledOnce();
    subscription.start();
    expect(connect).toHaveBeenCalledTimes(2);
    subscription.dispose();
    channels[1].status("CLOSED");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(connect).toHaveBeenCalledTimes(2);
    expect(channels[1].close).toHaveBeenCalledOnce();
    expect(onState).toHaveBeenLastCalledWith("connecting");
  });
});
