export type ShortcutActionId =
  | "open-command-palette"
  | "open-settings"
  | "close-settings"
  | "open-files"
  | "quit-app"
  | "toggle-play"
  | "resume-playback"
  | "resume-from-start"
  | "next-media"
  | "prev-media"
  | "remove-selected-media"
  | "seek-forward"
  | "seek-back"
  | "seek-forward-fine"
  | "seek-back-fine"
  | "frame-step-forward"
  | "frame-step-back"
  | "volume-up"
  | "volume-down"
  | "toggle-mute"
  | "speed-up"
  | "speed-down"
  | "toggle-shuffle"
  | "cycle-repeat"
  | "toggle-sort-direction"
  | "toggle-sort-title"
  | "toggle-sort-type"
  | "toggle-sidebar"
  | "toggle-transport"
  | "toggle-logs"
  | "panel-expand"
  | "panel-shrink"
  | "clear-logs"
  | "toggle-mini-player"
  | "toggle-fullscreen"
  | "toggle-theme"
  | "toggle-reveal-transport"
  | "rotate-cw"
  | "cycle-fit-mode"
  | "zoom-in"
  | "zoom-out"
  | "toggle-invert-colors"
  | "reset-viewport"
  | "change-subtitles"
  | "change-audio";

export type ShortcutAction = {
  id: ShortcutActionId;
  name: string;
  description: string;
  defaultHotkey: string;
  keywords?: string[];
};

export type ShortcutOverrides = Partial<Record<ShortcutActionId, string[]>>;

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  {
    id: "open-command-palette",
    name: "Open command palette",
    description: "Search and run any action from a command list.",
    defaultHotkey: "Mod+K",
  },
  {
    id: "open-settings",
    name: "Open settings",
    description: "Go to the settings page.",
    defaultHotkey: "Mod+,",
  },
  {
    id: "close-settings",
    name: "Back to workspace",
    description: "Leave settings and return to the workspace.",
    defaultHotkey: "Escape",
  },
  {
    id: "open-files",
    name: "Open files",
    description: "Open media files and load them into the playlist.",
    defaultHotkey: "Mod+O",
  },
  {
    id: "quit-app",
    name: "Quit app",
    description: "Close the whole app.",
    defaultHotkey: "Mod+Q",
    keywords: ["quit", "exit", "close", "power"],
  },
  {
    id: "toggle-play",
    name: "Play / pause",
    description: "Toggle playback of the active media.",
    defaultHotkey: "Space",
  },
  {
    id: "resume-playback",
    name: "Resume from saved position",
    description:
      "Answer the resume prompt: continue the active media from its saved position.",
    defaultHotkey: "Mod+Enter",
    keywords: ["resume", "continue", "saved position", "prompt"],
  },
  {
    id: "resume-from-start",
    name: "Play from start",
    description:
      "Answer the resume prompt: keep playing the active media from the beginning.",
    defaultHotkey: "Mod+Shift+Enter",
    keywords: ["resume", "start", "beginning", "prompt", "dismiss"],
  },
  {
    id: "next-media",
    name: "Next media",
    description: "Activate the next item in the current order.",
    defaultHotkey: "Mod+Right",
  },
  {
    id: "prev-media",
    name: "Previous media",
    description: "Activate the previous item in the current order.",
    defaultHotkey: "Mod+Left",
  },
  {
    id: "remove-selected-media",
    name: "Remove from playlist",
    description: "Remove the selected media from the playlist.",
    defaultHotkey: "Delete",
    keywords: ["remove", "delete", "drop", "playlist"],
  },
  {
    id: "seek-forward",
    name: "Seek forward 5s",
    description: "Jump the active media forward by 5 seconds.",
    defaultHotkey: "ArrowRight",
  },
  {
    id: "seek-back",
    name: "Seek back 5s",
    description: "Jump the active media back by 5 seconds.",
    defaultHotkey: "ArrowLeft",
  },
  {
    id: "seek-forward-fine",
    name: "Seek forward 1s",
    description: "Jump the active media forward by 1 second.",
    defaultHotkey: "Shift+ArrowRight",
  },
  {
    id: "seek-back-fine",
    name: "Seek back 1s",
    description: "Jump the active media back by 1 second.",
    defaultHotkey: "Shift+ArrowLeft",
  },
  {
    id: "frame-step-forward",
    name: "Frame step forward",
    description: "Pause and advance the active media by one frame (1/30s).",
    defaultHotkey: ".",
    keywords: ["frame", "step", "advance", "next frame"],
  },
  {
    id: "frame-step-back",
    name: "Frame step back",
    description: "Pause and step the active media back by one frame (1/30s).",
    defaultHotkey: ",",
    keywords: ["frame", "step", "previous frame"],
  },
  {
    id: "volume-up",
    name: "Volume up",
    description: "Raise playback volume by 5%.",
    defaultHotkey: "ArrowUp",
  },
  {
    id: "volume-down",
    name: "Volume down",
    description: "Lower playback volume by 5%.",
    defaultHotkey: "ArrowDown",
  },
  {
    id: "toggle-mute",
    name: "Mute / unmute",
    description: "Toggle mute on the active media.",
    defaultHotkey: "M",
  },
  {
    id: "speed-up",
    name: "Speed up",
    description: "Increase playback speed by 0.1x (up to 2x).",
    defaultHotkey: "]",
  },
  {
    id: "speed-down",
    name: "Speed down",
    description: "Decrease playback speed by 0.1x (down to 0.5x).",
    defaultHotkey: "[",
  },
  {
    id: "toggle-shuffle",
    name: "Toggle shuffle",
    description: "Shuffle the play order for next/prev and auto-advance.",
    defaultHotkey: "S",
  },
  {
    id: "cycle-repeat",
    name: "Cycle repeat",
    description: "Cycle repeat mode: off, all, then one.",
    defaultHotkey: "R",
  },
  {
    id: "toggle-sort-direction",
    name: "Toggle sort direction",
    description: "Flip the playlist between ascending and descending order.",
    defaultHotkey: "Mod+Shift+S",
  },
  {
    id: "toggle-sort-title",
    name: "Toggle sort by title",
    description: "Add or remove title as a playlist sort field.",
    defaultHotkey: "Mod+Shift+N",
    keywords: ["sort", "order", "title", "name"],
  },
  {
    id: "toggle-sort-type",
    name: "Toggle sort by type",
    description: "Add or remove type (file format) as a playlist sort field.",
    defaultHotkey: "Mod+Shift+Y",
    keywords: ["sort", "order", "type", "format", "extension"],
  },
  {
    id: "toggle-sidebar",
    name: "Toggle sidebar",
    description: "Show or hide the playlist sidebar.",
    defaultHotkey: "Mod+B",
    keywords: ["playlist", "panel"],
  },
  {
    id: "toggle-transport",
    name: "Toggle transport bar",
    description: "Show or hide the transport bar.",
    defaultHotkey: "Mod+J",
    keywords: ["bottom bar", "controls", "playback bar"],
  },
  {
    id: "toggle-logs",
    name: "Toggle logs panel",
    description: "Show or hide the application logs panel.",
    defaultHotkey: "Mod+Shift+J",
    keywords: ["log", "logs", "application log", "console", "debug", "panel"],
  },
  {
    id: "panel-expand",
    name: "Expand panel",
    description: "Grow the focused panel (sidebar or logs).",
    defaultHotkey: "Mod+Alt+=",
  },
  {
    id: "panel-shrink",
    name: "Shrink panel",
    description: "Shrink the focused panel (sidebar or logs).",
    defaultHotkey: "Mod+Alt+-",
  },
  {
    id: "clear-logs",
    name: "Clear logs",
    description: "Remove all lines from the application logs panel.",
    defaultHotkey: "Mod+Shift+K",
    keywords: ["log", "logs", "clear", "empty", "console"],
  },
  {
    id: "toggle-mini-player",
    name: "Toggle mini player",
    description:
      "Hide the content viewport and shrink the window to the sidebar and transport bar (mini player), or restore it. Toggle the sidebar too for a bar-only mini.",
    defaultHotkey: "Mod+Shift+M",
    keywords: [
      "mini",
      "compact",
      "bottom bar",
      "shrink",
      "minimize",
      "tiny",
      "playlist",
      "content",
      "viewport",
      "hide content",
      "main",
    ],
  },
  {
    id: "toggle-fullscreen",
    name: "Toggle fullscreen",
    description: "Enter or leave fullscreen playback.",
    defaultHotkey: "F11",
    keywords: ["full screen", "immersive"],
  },
  {
    id: "toggle-theme",
    name: "Toggle theme",
    description: "Cycle the theme: light, dark, system.",
    defaultHotkey: "Mod+Shift+L",
  },
  {
    id: "toggle-reveal-transport",
    name: "Toggle reveal transport on hover",
    description:
      "When the transport bar is hidden, show it while the mouse is over the video.",
    defaultHotkey: "Mod+Shift+H",
    keywords: ["bottom bar", "hover", "auto show", "auto hide"],
  },
  {
    id: "rotate-cw",
    name: "Rotate clockwise",
    description: "Rotate the video 90 degrees clockwise (cycles back to 0).",
    defaultHotkey: "Mod+Shift+R",
    keywords: ["rotate", "turn", "orientation", "sideways"],
  },
  {
    id: "cycle-fit-mode",
    name: "Cycle fit mode",
    description:
      "Cycle how the video fits its frame: contain, cover, then fill.",
    defaultHotkey: "F",
    keywords: ["fit", "aspect", "contain", "cover", "fill", "crop", "stretch"],
  },
  {
    id: "zoom-in",
    name: "Zoom in",
    description: "Zoom into the video by 10% (up to 4x).",
    defaultHotkey: "=",
    keywords: ["zoom", "magnify", "scale"],
  },
  {
    id: "zoom-out",
    name: "Zoom out",
    description: "Zoom out of the video by 10% (down to 1x).",
    defaultHotkey: "-",
    keywords: ["zoom", "scale"],
  },
  {
    id: "toggle-invert-colors",
    name: "Invert video colors",
    description: "Toggle an inverted (negative) picture.",
    defaultHotkey: "I",
    keywords: ["invert", "inverted", "negative", "colors", "colours", "filter"],
  },
  {
    id: "reset-viewport",
    name: "Reset viewport",
    description:
      "Reset rotation, fit mode, zoom and color inversion to defaults.",
    defaultHotkey: "Mod+0",
    keywords: ["reset", "transform", "rotate", "zoom", "fit"],
  },
  {
    id: "change-subtitles",
    name: "Change subtitles",
    description: "Pick a subtitle track (or none) for the active media.",
    defaultHotkey: "Mod+Shift+T",
    keywords: ["subtitle", "captions", "tracks", "audio"],
  },
  {
    id: "change-audio",
    name: "Change audio track",
    description: "Pick an audio track for the active media.",
    defaultHotkey: "Mod+Shift+A",
    keywords: ["audio", "track", "language", "sound"],
  },
];
