import type { TauriWindow, WindowController } from "@pziel/pureui";
import { getCurrentWindow } from "@tauri-apps/api/window";

export function createWindowController(
  getWindow: () => TauriWindow = getCurrentWindow,
): WindowController {
  const win = getWindow();
  return {
    isFullscreen: () => win.isFullscreen(),
    setFullscreen: (fullscreen) => win.setFullscreen(fullscreen),
    onFullscreenChange: async (listener) => {
      let last = await win.isFullscreen();
      return win.onResized(() => {
        win.isFullscreen().then((current) => {
          if (current === last) {
            return;
          }
          last = current;
          listener(current);
        });
      });
    },
  };
}
