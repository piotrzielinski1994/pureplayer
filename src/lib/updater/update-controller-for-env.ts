import {
  createDeltaUpdateController,
  createNoopUpdateController,
  type DeltaUpdateLog,
  type UpdateController,
  type UpdateProgress,
} from "@pziel/pureui";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";
import { log } from "@/lib/logging/log";

export const logUpdate: DeltaUpdateLog = (level, message) =>
  log[level](`update: ${message}`);

export function createUpdateControllerForEnv(): UpdateController {
  if (!isTauri()) {
    log.info("update: noop controller (not a Tauri host)");
    return createNoopUpdateController();
  }
  log.info("update: delta controller installed");
  return createDeltaUpdateController({
    check: () => invoke<{ version: string } | null>("update_check"),
    install: () => invoke<void>("update_install"),
    relaunch,
    listenProgress: (onProgress) =>
      listen<UpdateProgress>("update-progress", (event) =>
        onProgress(event.payload),
      ),
    log: logUpdate,
  });
}
