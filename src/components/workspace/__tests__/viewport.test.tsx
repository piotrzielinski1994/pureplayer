import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Viewport } from "@/components/workspace/viewport";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import {
  mpvLoadFile,
  mpvPause,
  mpvPlay,
  mpvSeek,
  mpvSetInvertColors,
  mpvSetTransform,
} from "@/lib/mpv";
import { quitApp } from "@/lib/tauri";
import { fixtureMedia } from "./fixtures";

const prepareMediaUrl = vi.fn(
  (
    path: string,
  ): Promise<{
    url: string;
    durationSec: number | null;
    swapId: number | null;
  }> =>
    Promise.resolve({
      url: `asset://localhost${path}`,
      durationSec: null,
      swapId: null,
    }),
);

const toggleFullscreen = vi.fn(() => Promise.resolve());
const logPlayback = vi.fn((message: string) => {
  void message;
  return Promise.resolve();
});
const watchAudioReady = vi.fn(() => Promise.resolve(() => {}));

// Every file plays through the native mpv window when mpv starts (`mpvWorks`);
// otherwise it takes the ffmpeg fallback. The working player stub: `track-list` reports two audio tracks and
// one subtitle, like a disc rip. Everything else is a resolved no-op.
let mpvWorks = false;
// Windows ships no ffmpeg sidecars: there an mpv failure is final.
let ffmpegFallback = true;
const mpvShowText = vi.fn((_message: string, _durationMs: number) =>
  Promise.resolve(),
);
const TRACK_FIXTURE = [
  { id: 1, type: "video", codec: "hevc" },
  {
    id: 2,
    type: "audio",
    codec: "truehd",
    lang: "eng",
    title: "Atmos 7.1",
    default: true,
  },
  { id: 3, type: "audio", codec: "ac3", lang: "eng", title: "AC-3 5.1" },
  {
    id: 4,
    type: "sub",
    codec: "hdmv_pgs_subtitle",
    lang: "eng",
    title: "SDH",
  },
];

// mpv's `duration` observation fires once, while the file loads - often before
// the JS listener attaches. Tests set this to check the explicit read.
let mpvDuration: number | null = null;

const mpvGetProperty = vi.fn((name: string): Promise<unknown> => {
  if (name === "duration") {
    return Promise.resolve(mpvDuration);
  }
  if (name === "track-list/count") {
    return Promise.resolve(TRACK_FIXTURE.length);
  }
  const match = name.match(/^track-list\/(\d+)\/(.+)$/);
  if (match) {
    const entry = TRACK_FIXTURE[Number(match[1])] as
      | Record<string, unknown>
      | undefined;
    if (!entry) {
      return Promise.resolve(null);
    }
    const field = match[2];
    if (field === "id") return Promise.resolve(entry.id ?? null);
    if (field === "type") return Promise.resolve(entry.type ?? null);
    if (field === "codec") return Promise.resolve(entry.codec ?? null);
    if (field === "lang") return Promise.resolve(entry.lang ?? null);
    if (field === "title") return Promise.resolve(entry.title ?? null);
    if (field === "default") {
      return Promise.resolve(entry.default === true);
    }
    if (field === "forced") {
      return Promise.resolve(entry.forced === true);
    }
  }
  return Promise.resolve(null);
});

vi.mock("@/lib/mpv", () => ({
  ensureMpv: vi.fn(() => Promise.resolve(mpvWorks)),
  mpvLoadFile: vi.fn(() => Promise.resolve()),
  mpvPlay: vi.fn(() => Promise.resolve()),
  mpvPause: vi.fn(() => Promise.resolve()),
  mpvSeek: vi.fn(() => Promise.resolve()),
  mpvSetVolume: vi.fn(() => Promise.resolve()),
  mpvSetMuted: vi.fn(() => Promise.resolve()),
  mpvSetSpeed: vi.fn(() => Promise.resolve()),
  mpvSetSubtitle: vi.fn(() => Promise.resolve()),
  mpvSetAudio: vi.fn(() => Promise.resolve()),
  mpvSetMargins: vi.fn(() => Promise.resolve()),
  mpvSetInvertColors: vi.fn(() => Promise.resolve()),
  mpvSetTransform: vi.fn(() => Promise.resolve()),
  mpvShowText: (message: string, durationMs: number) =>
    mpvShowText(message, durationMs),
  getProperty: (name: string) => mpvGetProperty(name),
  observeProperties: vi.fn(() => Promise.resolve(() => {})),
  mpvDestroyAndReset: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/tauri", () => ({
  quitApp: vi.fn(() => Promise.resolve()),
  takePendingOpenPaths: vi.fn(() => Promise.resolve([])),
  watchOpenPaths: vi.fn(() => Promise.resolve(() => {})),
  prepareMediaUrl: (path: string) => prepareMediaUrl(path),
  openMediaFiles: vi.fn(() => Promise.resolve([])),
  toggleFullscreen: () => toggleFullscreen(),
  logPlayback: (message: string) => logPlayback(message),
  watchAudioReady: () => watchAudioReady(),
}));

vi.mock("@/lib/platform", () => ({
  hasFfmpegFallback: () => ffmpegFallback,
}));

function SelectButton({ id }: { id: string }) {
  const { selectNode } = useWorkspace();
  return <button onClick={() => selectNode(id)}>select-{id}</button>;
}

function PlayingProbe() {
  const { isPlaying } = useWorkspace();
  return <output aria-label="playing">{String(isPlaying)}</output>;
}

function CycleRepeatButton() {
  const { cycleRepeat } = useWorkspace();
  return <button onClick={() => cycleRepeat()}>cycle-repeat</button>;
}

function TogglePlayButton() {
  const { togglePlay } = useWorkspace();
  return <button onClick={() => togglePlay()}>toggle-play</button>;
}

function EndedButton() {
  const { reportEnded } = useWorkspace();
  return <button onClick={() => reportEnded()}>ended</button>;
}

function TransformButtons() {
  const { rotateClockwise, cycleFitMode, zoomBy } = useWorkspace();
  return (
    <>
      <button onClick={() => rotateClockwise()}>rotate-cw</button>
      <button onClick={() => cycleFitMode()}>cycle-fit</button>
      <button onClick={() => zoomBy(0.1)}>zoom-in</button>
    </>
  );
}

function InvertColorsButton() {
  const { toggleInvertColors } = useWorkspace();
  return <button onClick={() => toggleInvertColors()}>invert-colors</button>;
}

function AcceptResumeButton() {
  const { acceptResume } = useWorkspace();
  return <button onClick={() => acceptResume()}>accept-resume</button>;
}

function VolumeButtons() {
  const { changeVolume, toggleMute } = useWorkspace();
  return (
    <>
      <button onClick={() => changeVolume(-0.1)}>volume-down</button>
      <button onClick={() => toggleMute()}>mute</button>
    </>
  );
}

function InvertProbe() {
  const { viewportTransform } = useWorkspace();
  return (
    <output aria-label="invert">
      {String(viewportTransform.invertColors === true)}
    </output>
  );
}

function SidebarProbe() {
  const { isSidebarVisible } = useWorkspace();
  return <output aria-label="sidebar">{String(isSidebarVisible)}</output>;
}

function DurationProbe() {
  const { playbackDurationSec } = useWorkspace();
  return <output aria-label="duration">{playbackDurationSec}</output>;
}

const region = () => screen.getByRole("region", { name: /media viewport/i });
const findVideo = async () => {
  await waitFor(() => expect(document.querySelector("video")).not.toBeNull());
  return document.querySelector("video") as HTMLVideoElement;
};

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mpvWorks = false;
  ffmpegFallback = true;
  mpvDuration = null;
});

describe("Viewport", () => {
  // behavior: active video renders inside an accessible region (AC-004)
  it("should expose an accessible video-viewport region if mounted", () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    expect(region()).toBeInTheDocument();
  });

  // behavior: active video renders a real <video> element once prepared (AC-004)
  it("should render a video element if a video is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await findVideo();
  });

  // behavior: the file is prepared (probe/transcode) and its result is the <video> src (AC-003/AC-004)
  it("should source the video from the prepared url of the active path if a video is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(prepareMediaUrl).toHaveBeenCalledWith("/media/3 - Intro.mov"),
    );
    const video = await findVideo();
    expect(video.getAttribute("src")).toContain(
      "asset://localhost/media/3 - Intro.mov",
    );
  });

  // behavior: switching the active video prepares + sources the NEW file (AC-005)
  it("should source the newly selected file if selection switches", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <SelectButton id="v-9" />
      </WorkspaceProvider>,
    );

    await findVideo();
    await user.click(screen.getByRole("button", { name: "select-v-9" }));

    await waitFor(() => {
      const video = document.querySelector("video");
      expect(video?.getAttribute("src")).toContain("9 - Interlude.webm");
    });
  });

  // behavior: a preparing state shows while the file is probed/transcoded (AC-004)
  it("should show a preparing state before the source is ready", async () => {
    let resolvePrepare: (source: {
      url: string;
      durationSec: number | null;
      swapId: number | null;
    }) => void = () => {};
    prepareMediaUrl.mockReturnValueOnce(
      new Promise<{
        url: string;
        durationSec: number | null;
        swapId: number | null;
      }>((resolve) => {
        resolvePrepare = resolve;
      }),
    );
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    expect(within(region()).getByText(/preparing/i)).toBeInTheDocument();

    resolvePrepare({
      url: "asset://localhost/media/3 - Intro.mov",
      durationSec: null,
      swapId: null,
    });
    await findVideo();
  });

  // behavior: HLS streams report element.duration as Infinity, so the probed
  // duration is used for the readout instead of the bogus element value
  it("should report the probed duration if the element duration is not finite", async () => {
    prepareMediaUrl.mockResolvedValueOnce({
      url: "http://localhost:5000/0/index.m3u8",
      durationSec: 1922.581,
      swapId: null,
    });
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <DurationProbe />
      </WorkspaceProvider>,
    );

    const video = await findVideo();
    Object.defineProperty(video, "duration", {
      configurable: true,
      value: Infinity,
    });
    fireEvent(video, new Event("loadedmetadata"));

    await waitFor(() =>
      expect(screen.getByLabelText("duration").textContent).toBe("1922.581"),
    );
  });

  // behavior: a prepare failure surfaces an error, never a silent black screen (AC-004)
  it("should show an error message if preparing the file fails", async () => {
    prepareMediaUrl.mockRejectedValueOnce(new Error("ffmpeg transcode failed"));
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(within(region()).getByText(/could not play/i)).toBeInTheDocument(),
    );
  });

  // behavior: one playback-timeline line is logged on first frame, and only once
  // even if canplay re-fires (AC-010/AC-012)
  it("should log a single playback timeline on the first canplay if the video becomes ready", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    const video = await findVideo();
    fireEvent(video, new Event("canplay"));
    fireEvent(video, new Event("canplay"));

    await waitFor(() => expect(logPlayback).toHaveBeenCalledTimes(1));
    expect(logPlayback.mock.calls[0][0]).toContain('playback "3 - Intro"');
    expect(logPlayback.mock.calls[0][0]).toContain("total");
  });

  // behavior: a prepare failure logs a failure marker, not a timeline (AC-012)
  it("should log a prepare-failure marker if preparing the file fails", async () => {
    prepareMediaUrl.mockRejectedValueOnce(new Error("ffmpeg transcode failed"));
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(logPlayback).toHaveBeenCalledWith(
        'playback "3 - Intro": prepare FAILED',
      ),
    );
  });

  // behavior: switching while playing plays the new source once its data loads
  it("should play the new source on loadeddata if switched while playing", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <SelectButton id="v-9" />
      </WorkspaceProvider>,
    );

    await findVideo();
    await user.click(screen.getByRole("button", { name: "select-v-9" }));

    const video = await findVideo();
    fireEvent.loadedData(video);

    expect(video.paused).toBe(false);
  });

  // behavior: a volume change shows the new level in the top-right corner (F3)
  it("should show the volume level in the corner overlay if the volume changes", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <VolumeButtons />
      </WorkspaceProvider>,
    );
    await findVideo();
    expect(screen.queryByTestId("corner-overlay")).toBeNull();

    await user.click(screen.getByRole("button", { name: "volume-down" }));

    expect(screen.getByTestId("corner-overlay")).toHaveTextContent(
      "Volume: 90%",
    );
  });

  // behavior: muting shows "Muted" in the same corner slot (F3)
  it("should show Muted in the corner overlay if the volume is muted", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <VolumeButtons />
      </WorkspaceProvider>,
    );
    await findVideo();

    await user.click(screen.getByRole("button", { name: "mute" }));

    expect(screen.getByTestId("corner-overlay")).toHaveTextContent("Muted");
  });

  // behavior: the corner overlay already shows the level in mpv mode, so the
  // mpv OSD must NOT draw a second copy at the window's top-left (F3)
  it("should not draw the volume level through the mpv osd if an mkv is active", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-12">
        <Viewport />
        <VolumeButtons />
      </WorkspaceProvider>,
    );
    await waitFor(() =>
      expect(mpvGetProperty).toHaveBeenCalledWith("track-list/0/id"),
    );

    await user.click(screen.getByRole("button", { name: "volume-down" }));

    expect(screen.getByTestId("corner-overlay")).toHaveTextContent(
      "Volume: 90%",
    );
    expect(mpvShowText).not.toHaveBeenCalledWith(
      expect.stringContaining("Volume"),
      expect.any(Number),
    );
  });

  // behavior: mpv delivers `duration` as a one-shot property change that can
  // land before the listener attaches, so the duration is read after the load -
  // without it the transport shows 00:00 and a seek goes back to 0
  it("should report the duration read from mpv if no duration event arrives", async () => {
    mpvWorks = true;
    mpvDuration = 3620.75;
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-12">
        <Viewport />
        <DurationProbe />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(screen.getByLabelText("duration").textContent).toBe("3620.75"),
    );
  });

  // behavior: repeat-one replays the finished video - on ended the same element seeks
  // to 0 AND resumes playback even though isPlaying was already true (FR-4 repeat-one).
  it("should resume playback from 0 on ended if repeat is one", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <CycleRepeatButton />
        <TogglePlayButton />
      </WorkspaceProvider>,
    );

    const video = await findVideo();
    await user.click(screen.getByRole("button", { name: "cycle-repeat" }));
    await user.click(screen.getByRole("button", { name: "cycle-repeat" }));
    // Start playback so isPlaying is ALREADY true when the video ends - the real
    // repeat-one path (the bug: flipping isPlaying true->true won't re-fire play).
    await user.click(screen.getByRole("button", { name: "toggle-play" }));

    fireEvent.loadedData(video);
    // A real browser PAUSES the element when it fires `ended`; jsdom doesn't, so
    // pause it explicitly to reproduce the post-end paused state before replaying.
    video.pause();
    fireEvent.ended(video);

    await waitFor(() => expect(video.currentTime).toBe(0));
    expect(video.paused).toBe(false);
  });

  // behavior: the resume prompt does not touch playback until it is accepted,
  // and an acceptance that arrives after the media loaded still seeks (the
  // chosen position goes through the normal seek path)
  it("should seek a loaded video to the accepted resume position", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider
        media={fixtureMedia}
        initialActiveMediaId="v-3"
        initialProgress={{
          "/media/3 - Intro.mov": {
            positionSec: 42,
            durationSec: 100,
            updatedAtMs: 1,
          },
        }}
      >
        <Viewport />
        <AcceptResumeButton />
      </WorkspaceProvider>,
    );

    const video = await findVideo();
    expect(video.currentTime).toBe(0);
    Object.defineProperty(video, "readyState", {
      configurable: true,
      value: HTMLMediaElement.HAVE_METADATA,
    });
    await user.click(screen.getByRole("button", { name: "accept-resume" }));

    await waitFor(() => expect(video.currentTime).toBe(42));
  });

  // behavior: mpv can only seek a queued file, so an acceptance that arrives
  // after loadfile resolved seeks the live mpv instance
  it("should seek mpv to the accepted resume position if an mkv is active", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider
        media={fixtureMedia}
        initialActiveMediaId="v-12"
        initialProgress={{
          "/media/12 - Bridge.mkv": {
            positionSec: 42,
            durationSec: 100,
            updatedAtMs: 1,
          },
        }}
      >
        <Viewport />
        <AcceptResumeButton />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(mpvGetProperty).toHaveBeenCalledWith("track-list/0/id"),
    );
    await user.click(screen.getByRole("button", { name: "accept-resume" }));

    await waitFor(() => expect(mpvSeek).toHaveBeenCalledWith(42));
  });

  // behavior: loading an mkv reads the track list for the track pickers, but
  // never dumps it into mpv's OSD (the listing covered the video on every load)
  it("should keep the mkv track list out of the osd if an mkv loads in mpv", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <SelectButton id="v-12" />
      </WorkspaceProvider>,
    );

    await user.click(screen.getByRole("button", { name: "select-v-12" }));

    await waitFor(() =>
      expect(mpvGetProperty).toHaveBeenCalledWith("track-list/0/id"),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mpvShowText).not.toHaveBeenCalled();
  });

  // behavior: the mpv path inverts via mpv's own filter, since an HTML overlay
  // (CSS filter) is hidden behind the native mpv window (CLAUDE.md playback rule)
  it("should invert colors through mpv's negate filter if an mkv is active", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <SelectButton id="v-12" />
        <InvertColorsButton />
      </WorkspaceProvider>,
    );

    await user.click(screen.getByRole("button", { name: "select-v-12" }));
    await waitFor(() =>
      expect(mpvGetProperty).toHaveBeenCalledWith("track-list/0/id"),
    );

    await user.click(screen.getByRole("button", { name: "invert-colors" }));

    await waitFor(() => expect(mpvSetInvertColors).toHaveBeenCalledWith(true));
  });

  // behavior: every format plays through the native mpv window when mpv starts,
  // so no file is transcoded by ffmpeg
  it("should play a non-mkv file through mpv if mpv is available", async () => {
    mpvWorks = true;
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(mpvLoadFile).toHaveBeenCalledWith("/media/3 - Intro.mov"),
    );
    expect(prepareMediaUrl).not.toHaveBeenCalled();
  });

  // behavior: without the ffmpeg fallback (Windows) an mpv start failure is shown, never transcoded (AC-004)
  it("should show an error and not prepare through ffmpeg if mpv fails to start without the ffmpeg fallback", async () => {
    ffmpegFallback = false;
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(within(region()).getByText(/could not play/i)).toBeInTheDocument(),
    );
    expect(prepareMediaUrl).not.toHaveBeenCalled();
  });

  // behavior: without the ffmpeg fallback (Windows) an mpv load failure is shown, never transcoded (AC-004)
  it("should show an error and not prepare through ffmpeg if mpv fails to load the file without the ffmpeg fallback", async () => {
    mpvWorks = true;
    ffmpegFallback = false;
    vi.mocked(mpvLoadFile).mockRejectedValueOnce(new Error("loadfile failed"));
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(within(region()).getByText(/could not play/i)).toBeInTheDocument(),
    );
    expect(prepareMediaUrl).not.toHaveBeenCalled();
  });

  // regression: mpv with `keep-open` pauses itself at the end of a file (`set
  // pause yes` on EOF) and `loadfile` inherits that pause - so the play state
  // must be applied AFTER the new file is queued. Unpausing before the load only
  // unpauses the FINISHED file (mpv pauses again at its EOF) and the next track
  // then stays paused at 0:00.
  it("should unpause the newly loaded file after the previous one ended in mpv mode", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    const endedMedia: typeof fixtureMedia = [
      { id: "e-a", name: "a.mp4", format: "MP4", path: "/m/a.mp4" },
      { id: "e-b", name: "b.mp4", format: "MP4", path: "/m/b.mp4" },
    ];
    render(
      <WorkspaceProvider media={endedMedia} initialActiveMediaId="e-b">
        <Viewport />
        <SelectButton id="e-b" />
        <SelectButton id="e-a" />
        <EndedButton />
      </WorkspaceProvider>,
    );

    await waitFor(() => expect(mpvLoadFile).toHaveBeenCalledWith("/m/b.mp4"));
    await user.click(screen.getByRole("button", { name: "select-e-b" }));
    await waitFor(() => expect(mpvPlay).toHaveBeenCalled());
    // e-b is the last file in play order with repeat off -> playback stops
    await user.click(screen.getByRole("button", { name: "ended" }));
    await waitFor(() => expect(mpvPause).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: "select-e-a" }));
    await waitFor(() => expect(mpvLoadFile).toHaveBeenCalledWith("/m/a.mp4"));

    const newFileLoad = vi.mocked(mpvLoadFile).mock.invocationCallOrder[1];
    const lastPlay = vi.mocked(mpvPlay).mock.invocationCallOrder.at(-1) ?? 0;
    expect(lastPlay).toBeGreaterThan(newFileLoad);
  });

  // regression: `keep-open` leaves mpv paused at EOF, and a replay (repeat-one,
  // or repeat-all with one file) keeps isPlaying true, so the play effect never
  // re-fires - the seek back to 0 must unpause mpv itself.
  it("should unpause mpv after the replay seek if repeat is one in mpv mode", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <CycleRepeatButton />
        <TogglePlayButton />
        <EndedButton />
      </WorkspaceProvider>,
    );
    await waitFor(() => expect(mpvLoadFile).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "cycle-repeat" }));
    await user.click(screen.getByRole("button", { name: "cycle-repeat" }));
    await user.click(screen.getByRole("button", { name: "toggle-play" }));
    await waitFor(() => expect(mpvPlay).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: "ended" }));

    await waitFor(() => expect(mpvSeek).toHaveBeenCalledWith(0));
    const replaySeek = vi.mocked(mpvSeek).mock.invocationCallOrder.at(-1) ?? 0;
    await waitFor(() => {
      const lastPlay = vi.mocked(mpvPlay).mock.invocationCallOrder.at(-1) ?? 0;
      expect(lastPlay).toBeGreaterThan(replaySeek);
    });
  });

  // behavior: the <video> CSS transform cannot reach the mpv picture, so
  // rotation, fit and zoom go to mpv
  it("should apply rotation, fit and zoom through mpv if mpv is active", async () => {
    mpvWorks = true;
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <TransformButtons />
      </WorkspaceProvider>,
    );
    await waitFor(() => expect(mpvLoadFile).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: "rotate-cw" }));
    await user.click(screen.getByRole("button", { name: "cycle-fit" }));
    await user.click(screen.getByRole("button", { name: "zoom-in" }));

    await waitFor(() =>
      expect(mpvSetTransform).toHaveBeenLastCalledWith({
        rotationDeg: 90,
        fitMode: "cover",
        zoom: 1.1,
      }),
    );
  });

  // behavior: the active video's name is shown in the viewport once ready (AC-004)
  it("should show the active video's name if a video is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(within(region()).getByText(/3 - Intro/i)).toBeInTheDocument(),
    );
  });

  // behavior: the title overlay auto-hides after 5s of playback (AC-018)
  it("should hide the active video's name after 5 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await findVideo();
    await waitFor(() =>
      expect(within(region()).getByText(/3 - Intro/i)).toBeInTheDocument(),
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(within(region()).queryByText(/3 - Intro/i)).not.toBeInTheDocument();
  });

  // behavior: switching the active video re-shows the title for the new file (AC-018)
  it("should re-show the title if the active video switches after the timeout", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <SelectButton id="v-9" />
      </WorkspaceProvider>,
    );

    await findVideo();
    await waitFor(() =>
      expect(within(region()).getByText(/3 - Intro/i)).toBeInTheDocument(),
    );
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(within(region()).queryByText(/3 - Intro/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "select-v-9" }));

    await waitFor(() =>
      expect(within(region()).getByText(/9 - Interlude/i)).toBeInTheDocument(),
    );
  });

  // side-effect-contract: double-clicking the viewport toggles native fullscreen (AC-006)
  it("should call toggleFullscreen once if the viewport is double-clicked", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    await user.dblClick(region());

    expect(toggleFullscreen).toHaveBeenCalledTimes(1);
  });

  // side-effect-contract: a single click on the viewport toggles play/pause
  it("should toggle play to pause if the viewport is single-clicked", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <PlayingProbe />
      </WorkspaceProvider>,
    );

    expect(screen.getByLabelText("playing")).toHaveTextContent("false");

    await user.click(region());

    await waitFor(() =>
      expect(screen.getByLabelText("playing")).toHaveTextContent("true"),
    );
  });

  // side-effect-contract: a double-click must NOT leave a stray single-click toggle behind
  it("should not toggle play if the viewport is double-clicked", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <PlayingProbe />
      </WorkspaceProvider>,
    );

    await user.dblClick(region());

    expect(screen.getByLabelText("playing")).toHaveTextContent("false");
  });

  // behavior: a single click with no active video is a safe no-op
  it("should not throw and stay paused if the viewport is single-clicked with no active video", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia}>
        <Viewport />
        <PlayingProbe />
      </WorkspaceProvider>,
    );

    await user.click(region());

    expect(screen.getByLabelText("playing")).toHaveTextContent("false");
  });

  // behavior: right-clicking the video opens a context menu with a quit option
  // (there is no other way out when the window chrome is hidden)
  it("should show a quit option on right-click if a video is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    fireEvent.contextMenu(region());

    expect(
      await screen.findByRole("menuitem", { name: /quit/i }),
    ).toBeInTheDocument();
  });

  // behavior: the context menu toggles the sidebar, so a hidden sidebar has a
  // mouse path back (F5)
  it.each([
    [false, /toggle sidebar/i, "false"],
    [true, /toggle sidebar/i, "true"],
  ])(
    "should toggle the sidebar from the context menu if it starts hidden=%s",
    async (hidden, label, expected) => {
      const user = userEvent.setup();
      render(
        <WorkspaceProvider
          media={fixtureMedia}
          initialActiveMediaId="v-3"
          initialSidebarHidden={hidden}
        >
          <Viewport />
          <SidebarProbe />
        </WorkspaceProvider>,
      );

      fireEvent.contextMenu(region());
      await user.click(await screen.findByRole("menuitem", { name: label }));

      expect(screen.getByLabelText("sidebar")).toHaveTextContent(expected);
    },
  );

  // behavior: the context menu toggles inverted colors
  it("should toggle inverted colors from the context menu if a video is active", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
        <InvertProbe />
      </WorkspaceProvider>,
    );

    fireEvent.contextMenu(region());
    await user.click(
      await screen.findByRole("menuitem", { name: /toggle invert/i }),
    );
    expect(screen.getByLabelText("invert")).toHaveTextContent("true");

    fireEvent.contextMenu(region());
    await user.click(
      await screen.findByRole("menuitem", { name: /toggle invert/i }),
    );
    expect(screen.getByLabelText("invert")).toHaveTextContent("false");
  });

  // behavior: with nothing loaded there is no picture to invert
  it("should not offer inverting colors on right-click if no media is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia}>
        <Viewport />
      </WorkspaceProvider>,
    );

    fireEvent.contextMenu(region());
    await screen.findByRole("menuitem", { name: /quit/i });

    expect(
      screen.queryByRole("menuitem", { name: /toggle invert/i }),
    ).toBeNull();
  });

  // side-effect-contract: choosing the quit option closes the app
  it("should quit the app if the context menu quit option is chosen", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-3">
        <Viewport />
      </WorkspaceProvider>,
    );

    fireEvent.contextMenu(region());
    await user.click(await screen.findByRole("menuitem", { name: /quit/i }));

    expect(quitApp).toHaveBeenCalledTimes(1);
  });

  // behavior: the quit option must stay reachable even with nothing loaded -
  // the empty viewport is exactly where no video chrome exists to escape from
  it("should show a quit option on right-click if no media is active", async () => {
    render(
      <WorkspaceProvider media={fixtureMedia}>
        <Viewport />
      </WorkspaceProvider>,
    );

    fireEvent.contextMenu(region());

    expect(
      await screen.findByRole("menuitem", { name: /quit/i }),
    ).toBeInTheDocument();
  });

  // behavior: empty state placeholder + no <video> when nothing is active (Empty)
  it("should render a no-video placeholder and no media element if no media is active", () => {
    const { container } = render(
      <WorkspaceProvider media={fixtureMedia}>
        <Viewport />
      </WorkspaceProvider>,
    );

    expect(within(region()).getByText(/no media/i)).toBeInTheDocument();
    expect(container.querySelector("video")).toBeNull();
  });
});
