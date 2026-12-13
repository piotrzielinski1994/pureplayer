import { describe, expect, it } from "vitest";

import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";

describe("createInMemorySettingsStore", () => {
  // behavior: an empty store loads DEFAULT_SETTINGS (AC-001, E-1)
  it("should return DEFAULT_SETTINGS if the store was created empty", async () => {
    const store = createInMemorySettingsStore();

    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
  });
});
