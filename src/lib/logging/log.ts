import { createAppLog, createPluginLogSink } from "@pziel/pureui";
import { debug, error, info, trace, warn } from "@tauri-apps/plugin-log";

export const { log, logError, logOutcome } = createAppLog(
  createPluginLogSink({ trace, debug, info, warn, error }),
);
