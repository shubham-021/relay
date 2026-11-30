import { describe, test, expect } from "bun:test";
import {
  accentForeground,
  createAccentPickerScheduler,
  normalizeHex,
} from "../lib/accent";

describe("accent color utilities", () => {
  test("normalizeHex normalizes 3-digit and 6-digit hex codes and rejects invalid input", () => {
    expect(normalizeHex("abc")).toBe("#aabbcc");
    expect(normalizeHex(" #FF00AA ")).toBe("#ff00aa");
    expect(normalizeHex("#3B82F6")).toBe("#3b82f6");
    expect(normalizeHex("not-a-color")).toBeNull();
    expect(normalizeHex("#12345")).toBeNull();
  });

  test("accentForeground picks contrasting foreground based on luminance", () => {
    expect(accentForeground("#ffffff")).toBe("oklch(0.2 0.02 250)");
    expect(accentForeground("#eab308")).toBe("oklch(0.2 0.02 250)");
    expect(accentForeground("#000000")).toBe("oklch(0.98 0.01 70)");
    expect(accentForeground("#8b5cf6")).toBe("oklch(0.98 0.01 70)");
  });
});

describe("createAccentPickerScheduler", () => {
  function createFakeClock() {
    let nextFrameId = 1;
    let nextTimerId = 1;
    const frames = new Map<number, () => void>();
    const timers = new Map<number, () => void>();

    return {
      scheduleFrame(cb: () => void) {
        const id = nextFrameId++;
        frames.set(id, cb);
        return id;
      },
      cancelFrame(id: number) {
        frames.delete(id);
      },
      scheduleTimer(cb: () => void) {
        const id = nextTimerId++;
        timers.set(id, cb);
        return id as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimer(id: ReturnType<typeof setTimeout>) {
        timers.delete(id as unknown as number);
      },
      runNextFrame() {
        const entries = [...frames.entries()];
        frames.clear();
        for (const [, cb] of entries) cb();
      },
      runTimers() {
        const entries = [...timers.entries()];
        timers.clear();
        for (const [, cb] of entries) cb();
      },
      pendingFramesCount: () => frames.size,
      pendingTimersCount: () => timers.size,
    };
  }

  test("coalesces rapid drag inputs to one rAF preview and one debounced commit", () => {
    const clock = createFakeClock();
    const previews: string[] = [];
    const commits: Array<{ hex: string; reason: string }> = [];

    const scheduler = createAccentPickerScheduler({
      delayMs: 300,
      onPreview: (hex) => previews.push(hex),
      onCommit: (hex, reason) => commits.push({ hex, reason }),
      scheduleFrame: clock.scheduleFrame,
      cancelFrame: clock.cancelFrame,
      scheduleTimer: clock.scheduleTimer,
      clearTimer: clock.clearTimer,
    });

    scheduler.onInput("#111111");
    scheduler.onInput("#222222");
    scheduler.onInput("#333333");

    expect(scheduler.isPicking()).toBe(true);
    expect(previews).toEqual([]);
    expect(commits).toEqual([]);
    expect(clock.pendingFramesCount()).toBe(1);
    expect(clock.pendingTimersCount()).toBe(1);

    clock.runNextFrame();
    expect(previews).toEqual(["#333333"]);
    expect(commits).toEqual([]);

    clock.runTimers();
    expect(commits).toEqual([{ hex: "#333333", reason: "settled" }]);
    expect(scheduler.isPicking()).toBe(false);
  });

  test("flush commits immediately and subsequent blur is a no-op", () => {
    const clock = createFakeClock();
    const commits: Array<{ hex: string; reason: string }> = [];

    const scheduler = createAccentPickerScheduler({
      delayMs: 300,
      onPreview: () => {},
      onCommit: (hex, reason) => commits.push({ hex, reason }),
      scheduleFrame: clock.scheduleFrame,
      cancelFrame: clock.cancelFrame,
      scheduleTimer: clock.scheduleTimer,
      clearTimer: clock.clearTimer,
    });

    scheduler.onInput("#abcdef");
    scheduler.flush();
    expect(commits).toEqual([{ hex: "#abcdef", reason: "flush" }]);
    expect(clock.pendingFramesCount()).toBe(0);
    expect(clock.pendingTimersCount()).toBe(0);
    expect(scheduler.isPicking()).toBe(false);

    // Calling flush again does not double-commit
    scheduler.flush();
    expect(commits).toHaveLength(1);
  });

  test("cancel drops pending picker preview and commit when preset or Set overrides", () => {
    const clock = createFakeClock();
    const previews: string[] = [];
    const commits: string[] = [];

    const scheduler = createAccentPickerScheduler({
      delayMs: 300,
      onPreview: (hex) => previews.push(hex),
      onCommit: (hex) => commits.push(hex),
      scheduleFrame: clock.scheduleFrame,
      cancelFrame: clock.cancelFrame,
      scheduleTimer: clock.scheduleTimer,
      clearTimer: clock.clearTimer,
    });

    scheduler.onInput("#123456");
    scheduler.cancel();

    expect(scheduler.isPicking()).toBe(false);
    expect(clock.pendingFramesCount()).toBe(0);
    expect(clock.pendingTimersCount()).toBe(0);

    clock.runNextFrame();
    clock.runTimers();
    expect(previews).toEqual([]);
    expect(commits).toEqual([]);
  });
});
