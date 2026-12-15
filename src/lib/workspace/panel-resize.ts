import { type PanelResizeTarget, resolveFocusedPanel } from "@pziel/pureui";

export type PanelGroupKey = "workspace" | "main";

export const LOGS_RESIZE_TARGET: PanelResizeTarget<PanelGroupKey> = {
  group: "main",
  panelId: "logs",
  siblingId: "viewport",
  min: 10,
  max: 70,
};

export function resolveResizeTarget(
  activeEl: Element | null,
): PanelResizeTarget<PanelGroupKey> | null {
  return (
    resolveFocusedPanel(activeEl) ??
    (activeEl?.closest("[data-panel]")?.id === "logs"
      ? LOGS_RESIZE_TARGET
      : null)
  );
}
