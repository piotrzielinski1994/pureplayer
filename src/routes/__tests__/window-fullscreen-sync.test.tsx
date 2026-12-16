import type { WindowController } from "@pziel/pureui";
import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type SettingsStore,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { WindowFullscreenSettingsSync } from "@/routes/__root";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/logging/log")>()),
  log,
}));

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

function fakeController() {
  let emit: ((fullscreen: boolean) => void) | undefined;
  const controller = {
    isFullscreen: vi.fn(() => Promise.resolve(false)),
    setFullscreen: vi.fn((_fullscreen: boolean) => Promise.resolve()),
    onFullscreenChange: vi.fn((listener: (fullscreen: boolean) => void) => {
      emit = listener;
      return Promise.resolve(() => {});
    }),
  } satisfies WindowController;
  return { controller, emit: (fullscreen: boolean) => emit?.(fullscreen) };
}

function spiedStore(initial: Settings) {
  const inner = createInMemorySettingsStore(initial);
  const saveSpy = vi.fn(inner.save);
  const store: SettingsStore = { load: inner.load, save: saveSpy };
  return { store, saveSpy };
}

function renderSync(windowFullscreen: boolean) {
  const fake = fakeController();
  const { store, saveSpy } = spiedStore({
    ...DEFAULT_SETTINGS,
    windowFullscreen,
  });
  render(
    <SettingsProvider store={store}>
      <WindowFullscreenSettingsSync controller={fake.controller} />
    </SettingsProvider>,
  );
  return { fake, saveSpy };
}

const restoreLines = () =>
  log.info.mock.calls.filter(
    (call) => String(call[0]) === "window: restore fullscreen",
  );

describe("WindowFullscreenSettingsSync", () => {
  // side-effect-contract: a saved fullscreen is restored once on launch with one info line (AC-004, AC-005, TC-004)
  it("should restore fullscreen once and log it if the saved state is fullscreen", async () => {
    const { fake } = renderSync(true);

    await waitFor(() => {
      expect(fake.controller.setFullscreen).toHaveBeenCalledWith(true);
    });
    await waitFor(() => {
      expect(fake.controller.onFullscreenChange).toHaveBeenCalled();
    });

    expect(fake.controller.setFullscreen).toHaveBeenCalledTimes(1);
    expect(restoreLines()).toHaveLength(1);
  });

  // side-effect-contract: a saved windowed state never forces the window and logs no restore (AC-005, TC-005)
  it("should not set fullscreen or log a restore if the saved state is windowed", async () => {
    const { fake } = renderSync(false);

    await waitFor(() => {
      expect(fake.controller.onFullscreenChange).toHaveBeenCalled();
    });

    expect(fake.controller.setFullscreen).not.toHaveBeenCalled();
    expect(restoreLines()).toHaveLength(0);
  });

  // behavior: a runtime flip that differs from the saved value persists once; an equal one persists nothing (AC-006, TC-006)
  it("should persist each runtime fullscreen flip once if it differs from the saved value", async () => {
    const { fake, saveSpy } = renderSync(false);
    const savedValues = () =>
      saveSpy.mock.calls.map((call) => call[0].windowFullscreen);

    await waitFor(() => {
      expect(fake.controller.onFullscreenChange).toHaveBeenCalled();
    });

    act(() => {
      fake.emit(true);
    });
    await waitFor(() => {
      expect(savedValues()).toEqual([true]);
    });

    act(() => {
      fake.emit(true);
    });
    act(() => {
      fake.emit(false);
    });
    await waitFor(() => {
      expect(savedValues()).toEqual([true, false]);
    });
  });
});
