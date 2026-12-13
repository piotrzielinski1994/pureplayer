import { describe, expect, it } from "vitest";

import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

// Pick two real actions with distinct default bindings for the conflict tests,
// derived dynamically so the tests survive id/binding changes in the registry.
const distinctPair = (() => {
  for (const owner of SHORTCUT_ACTIONS) {
    const other = SHORTCUT_ACTIONS.find(
      (a) => a.id !== owner.id && a.defaultHotkey !== owner.defaultHotkey,
    );
    if (other) {
      return { owner, other };
    }
  }
  throw new Error("registry needs two actions with distinct bindings");
})();

describe("resolveShortcuts (array model)", () => {
  it("should return the override for toggle-play and defaults elsewhere", () => {
    const effective = resolveShortcuts({ "toggle-play": ["Mod+P"] });

    expect(effective["toggle-play"]).toEqual(["Mod+P"]);
    SHORTCUT_ACTIONS.filter((a) => a.id !== "toggle-play").forEach((action) => {
      expect(effective[action.id]).toEqual([action.defaultHotkey]);
    });
  });
});

describe("findConflict (array model)", () => {
  it("should return the owning action id if another action holds the hotkey", () => {
    const effective = resolveShortcuts({});
    const ownerKey = effective[distinctPair.owner.id][0];

    const owner = findConflict(ownerKey, distinctPair.other.id, effective);

    expect(owner).toBe(distinctPair.owner.id);
  });
});
