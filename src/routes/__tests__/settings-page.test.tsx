import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { settingsRoute } from "@/routes/settings";

vi.mock("@tanstack/react-router", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

describe("settings page", () => {
  // ui-contract: the window is transparent and the mpv window draws behind the
  // webview, so the settings page itself must paint an opaque background.
  it("should paint an opaque background over the whole page", async () => {
    const SettingsComponent = settingsRoute.options.component!;

    render(
      <HotkeysProvider>
        <SettingsProvider store={createInMemorySettingsStore()}>
          <ThemeProvider>
            <SettingsComponent />
          </ThemeProvider>
        </SettingsProvider>
      </HotkeysProvider>,
    );

    const heading = await screen.findByRole("heading", { name: "Settings" });
    const page = heading.closest("header")?.parentElement;

    expect(page?.className).toMatch(/\bbg-background\b/);
  });
});
