import { afterEach, describe, expect, it } from "vitest";
import {
  LOGS_RESIZE_TARGET,
  resolveResizeTarget,
} from "@/lib/workspace/panel-resize";

function mountPanel(id: string): HTMLButtonElement {
  const panel = document.createElement("div");
  panel.setAttribute("data-panel", "");
  panel.id = id;
  const button = document.createElement("button");
  panel.appendChild(button);
  document.body.appendChild(panel);
  return button;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("resolveResizeTarget", () => {
  // behavior: AC-002 / TC-002
  it("should resolve the sidebar, the Logs panel or nothing if given an element inside each panel", () => {
    const inSidebar = mountPanel("sidebar");
    const inLogs = mountPanel("logs");
    const inViewport = mountPanel("viewport");
    const inContent = mountPanel("content");

    expect(resolveResizeTarget(inSidebar)).toEqual({
      group: "workspace",
      panelId: "sidebar",
      siblingId: "content",
      min: 12,
      max: 40,
    });
    expect(resolveResizeTarget(inLogs)).toEqual(LOGS_RESIZE_TARGET);
    expect(LOGS_RESIZE_TARGET).toEqual({
      group: "main",
      panelId: "logs",
      siblingId: "viewport",
      min: 10,
      max: 70,
    });
    expect(resolveResizeTarget(inViewport)).toBeNull();
    expect(resolveResizeTarget(inContent)).toBeNull();
    expect(resolveResizeTarget(null)).toBeNull();
  });
});
