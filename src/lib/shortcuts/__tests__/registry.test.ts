import { describe, expect, it } from "vitest";

import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";

describe("shortcut registry", () => {
  // behavior: action ids must be unique so each maps to exactly one handler/binding (AC-003)
  it("should expose a unique id for every registered action if enumerated", () => {
    const ids = SHORTCUT_ACTIONS.map((action) => action.id);
    const uniqueIds = new Set(ids);

    expect(uniqueIds.size).toBe(ids.length);
  });

  // behavior: every action is displayable + bindable -> non-empty name and defaultHotkey (AC-003)
  it("should give every action a non-empty name and defaultHotkey if enumerated", () => {
    expect(SHORTCUT_ACTIONS.length).toBeGreaterThan(0);

    SHORTCUT_ACTIONS.forEach((action) => {
      expect(action.name.trim().length).toBeGreaterThan(0);
      expect(action.defaultHotkey.trim().length).toBeGreaterThan(0);
    });
  });
});
