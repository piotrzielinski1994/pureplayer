import { describe, expect, it } from "vitest";

import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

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

  // behavior: AC-001 / TC-001
  it("should register panel-expand and panel-shrink right after toggle-logs without a default conflict if enumerated", () => {
    const ids = SHORTCUT_ACTIONS.map((action) => action.id as string);
    const logsIndex = ids.indexOf("toggle-logs");

    expect(
      SHORTCUT_ACTIONS.find((action) => action.id === "panel-expand"),
    ).toEqual({
      id: "panel-expand",
      name: "Expand panel",
      description: "Grow the focused panel (sidebar or logs).",
      defaultHotkey: "Mod+Alt+=",
    });
    expect(
      SHORTCUT_ACTIONS.find((action) => action.id === "panel-shrink"),
    ).toEqual({
      id: "panel-shrink",
      name: "Shrink panel",
      description: "Shrink the focused panel (sidebar or logs).",
      defaultHotkey: "Mod+Alt+-",
    });
    expect(ids.indexOf("panel-expand")).toBe(logsIndex + 1);
    expect(ids.indexOf("panel-shrink")).toBe(logsIndex + 2);
    const defaults = resolveShortcuts({});
    expect(findConflict("Mod+Alt+=", "panel-expand", defaults)).toBeNull();
    expect(findConflict("Mod+Alt+-", "panel-shrink", defaults)).toBeNull();
  });

  // behavior: every button/menu action has a rebindable registry entry with its default hotkey
  it.each([
    ["toggle-sort-title", "Mod+Shift+N"],
    ["toggle-sort-type", "Mod+Shift+Y"],
    ["clear-logs", "Mod+Shift+K"],
    ["resume-playback", "Mod+Enter"],
    ["resume-from-start", "Mod+Shift+Enter"],
    ["quit-app", "Mod+Q"],
  ])("should register %s with the default hotkey %s", (id, hotkey) => {
    expect(
      SHORTCUT_ACTIONS.find((action) => action.id === id)?.defaultHotkey,
    ).toBe(hotkey);
  });

  // behavior: no two actions share a default hotkey (one global scope)
  it("should give every action a distinct default hotkey if enumerated", () => {
    const hotkeys = SHORTCUT_ACTIONS.map((action) => action.defaultHotkey);

    expect(new Set(hotkeys).size).toBe(hotkeys.length);
  });
});
