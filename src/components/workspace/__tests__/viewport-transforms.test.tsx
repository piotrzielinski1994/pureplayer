import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TransportBar } from "@/components/workspace/transport-bar";
import { Viewport } from "@/components/workspace/viewport";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { fixtureMedia } from "./fixtures";

// The viewport reaches the Tauri IPC boundary; mock that seam (not the
// components) so the real <video> can mount and reflect the transforms under jsdom.
vi.mock("@/lib/tauri", () => ({
  takePendingOpenPaths: vi.fn(() => Promise.resolve([])),
  watchOpenPaths: vi.fn(() => Promise.resolve(() => {})),
  watchAudioReady: vi.fn(() => Promise.resolve(() => {})),
  logPlayback: vi.fn(() => Promise.resolve()),
  prepareMediaUrl: (path: string) =>
    Promise.resolve({ url: `asset://localhost${path}`, durationSec: null }),
  openMediaFiles: vi.fn(() => Promise.resolve([])),
  toggleFullscreen: vi.fn(() => Promise.resolve()),
  watchFullscreen: vi.fn(() => Promise.resolve(() => {})),
  watchWindowFocus: vi.fn(() => Promise.resolve(() => {})),
  focusWebview: vi.fn(() => Promise.resolve()),
  expandDroppedPaths: vi.fn(() => Promise.resolve([])),
  watchFileDrop: vi.fn(() => Promise.resolve(() => {})),
}));

// A probe that exposes the new viewportTransform state + verbs as observable DOM,
// plus selectNode so a test can switch the active video and assert stickiness.
function Probe() {
  const {
    viewportTransform,
    rotateClockwise,
    cycleFitMode,
    zoomBy,
    toggleInvertColors,
    resetViewportTransform,
    selectNode,
    activeMediaId,
  } = useWorkspace();
  return (
    <div>
      <output aria-label="rotation">
        {String(viewportTransform.rotationDeg)}
      </output>
      <output aria-label="fit">{String(viewportTransform.fitMode)}</output>
      <output aria-label="zoom">{String(viewportTransform.zoom)}</output>
      <output aria-label="invert">
        {String(viewportTransform.invertColors === true)}
      </output>
      <output aria-label="active-id">{String(activeMediaId)}</output>
      <button onClick={() => rotateClockwise()}>rotate-cw</button>
      <button onClick={() => cycleFitMode()}>cycle-fit</button>
      <button onClick={() => zoomBy(0.1)}>zoom-in</button>
      <button onClick={() => zoomBy(-0.1)}>zoom-out</button>
      <button onClick={() => toggleInvertColors()}>invert-colors</button>
      <button onClick={() => resetViewportTransform()}>reset-viewport</button>
      <button onClick={() => selectNode("v-9")}>select-v-9</button>
    </div>
  );
}

const findVideo = async () => {
  await waitFor(() => expect(document.querySelector("video")).not.toBeNull());
  return document.querySelector("video") as HTMLVideoElement;
};

const renderProbe = (initialActiveMediaId?: string) =>
  render(
    <WorkspaceProvider
      media={fixtureMedia}
      initialActiveMediaId={initialActiveMediaId}
    >
      <TransportBar />
      <Viewport />
      <Probe />
    </WorkspaceProvider>,
  );

const clickN = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  times: number,
) => {
  const button = screen.getByRole("button", { name });
  for (let i = 0; i < times; i += 1) {
    await user.click(button);
  }
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("viewport transforms: rotate registry + verb + element (AC-001)", () => {
  // side-effect-contract: four rotate-cw calls cycle rotationDeg 0->90->180->270->0 (AC-001 / TC-001)
  it("should cycle rotationDeg 0->90->180->270->0 if rotateClockwise is called four times", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "rotate-cw", 1);
    expect(screen.getByLabelText("rotation")).toHaveTextContent("90");
    await clickN(user, "rotate-cw", 1);
    expect(screen.getByLabelText("rotation")).toHaveTextContent("180");
    await clickN(user, "rotate-cw", 1);
    expect(screen.getByLabelText("rotation")).toHaveTextContent("270");
    await clickN(user, "rotate-cw", 1);
    expect(screen.getByLabelText("rotation")).toHaveTextContent("0");
  });

  // side-effect-contract: the <video> inline transform includes rotate(90deg) after one rotate (AC-001 / TC-001)
  it("should set the element transform to include rotate(90deg) if rotated once", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "rotate-cw", 1);

    await waitFor(() =>
      expect(video.style.transform).toContain("rotate(90deg)"),
    );
  });
});

describe("viewport transforms: fit-mode registry + verb + element (AC-002)", () => {
  // side-effect-contract: three cycle-fit calls cycle contain->cover->fill->contain (AC-002 / TC-002)
  it("should cycle fitMode contain->cover->fill->contain if cycleFitMode is called three times", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "cycle-fit", 1);
    expect(screen.getByLabelText("fit")).toHaveTextContent("cover");
    await clickN(user, "cycle-fit", 1);
    expect(screen.getByLabelText("fit")).toHaveTextContent("fill");
    await clickN(user, "cycle-fit", 1);
    expect(screen.getByLabelText("fit")).toHaveTextContent("contain");
  });

  // side-effect-contract: the <video> object-fit reflects the current fit mode (AC-002 / TC-002)
  it("should set the element object-fit to cover if the fit mode is cycled once", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "cycle-fit", 1);

    await waitFor(() => expect(video.style.objectFit).toBe("cover"));
  });
});

describe("viewport transforms: zoom registry + verb + element (AC-003)", () => {
  // side-effect-contract: five +0.1 steps reach zoom 1.5 and the element scales(1.5) (AC-003 / TC-003)
  it("should step zoom to 1.5 and set the element transform to include scale(1.5) if zoomed in five times", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "zoom-in", 5);

    expect(screen.getByLabelText("zoom")).toHaveTextContent("1.5");
    await waitFor(() => expect(video.style.transform).toContain("scale(1.5)"));
  });

  // side-effect-contract: zooming in past the upper bound clamps zoom at 4 (AC-003 / TC-003 / E-2)
  it("should clamp zoom to 4 if zoomBy steps past the upper bound", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "zoom-in", 31);

    expect(screen.getByLabelText("zoom")).toHaveTextContent("4");
  });

  // side-effect-contract: zooming out past the lower bound clamps zoom at 1 (AC-003 / TC-003 / E-2)
  it("should clamp zoom to 1 if zoomBy steps below the lower bound", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "zoom-out", 5);

    expect(screen.getByLabelText("zoom")).toHaveTextContent("1");
  });

  // side-effect-contract: the zoomed element scales from its centre (AC-003)
  it("should set the element transform-origin to center if zoomed", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "zoom-in", 1);

    await waitFor(() => expect(video.style.transformOrigin).toBe("center"));
  });
});

describe("viewport transforms: reset registry + verb + element (AC-004)", () => {
  // side-effect-contract: reset restores rotation 0 / fit contain / zoom 1 on the element (AC-004 / TC-004)
  it("should restore rotation 0, fit contain and zoom 1 if reset after rotate+fit+zoom", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "rotate-cw", 1);
    await clickN(user, "cycle-fit", 1);
    await clickN(user, "zoom-in", 5);
    await clickN(user, "reset-viewport", 1);

    expect(screen.getByLabelText("rotation")).toHaveTextContent("0");
    expect(screen.getByLabelText("fit")).toHaveTextContent("contain");
    expect(screen.getByLabelText("zoom")).toHaveTextContent("1");
    await waitFor(() => {
      expect(video.style.objectFit).toBe("contain");
      expect(video.style.transform).toContain("rotate(0deg)");
      expect(video.style.transform).toContain("scale(1)");
    });
  });

  // behavior: the transform readout disappears after reset (AC-004 / AC-007 / TC-004)
  it("should hide the transform readout if reset is triggered after a transform", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "zoom-in", 5);
    expect(screen.getByText(/1\.5x/i)).toBeInTheDocument();

    await clickN(user, "reset-viewport", 1);

    expect(screen.queryByText(/1\.5x/i)).not.toBeInTheDocument();
  });
});

describe("viewport colors: invert registry + verb + element", () => {
  // side-effect-contract: toggling once applies an inverted CSS filter to the <video>
  it("should set the element filter to invert(1) if the colors are inverted", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "invert-colors", 1);

    expect(screen.getByLabelText("invert")).toHaveTextContent("true");
    await waitFor(() => expect(video.style.filter).toBe("invert(1)"));
  });

  // side-effect-contract: toggling again clears the filter
  it("should clear the element filter if the colors are inverted twice", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "invert-colors", 2);

    expect(screen.getByLabelText("invert")).toHaveTextContent("false");
    await waitFor(() => expect(video.style.filter).toBe(""));
  });

  // side-effect-contract: reset-viewport clears the inversion too
  it("should clear the inversion and its readout if reset-viewport runs", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    const video = await findVideo();
    await clickN(user, "invert-colors", 1);
    expect(screen.getByText("inverted")).toBeInTheDocument();

    await clickN(user, "reset-viewport", 1);

    expect(screen.getByLabelText("invert")).toHaveTextContent("false");
    await waitFor(() => expect(video.style.filter).toBe(""));
  });
});

describe("viewport transforms: session-sticky across switch (AC-005)", () => {
  // side-effect-contract: transform state survives an active-video switch and the new element re-applies it (AC-005 / TC-005 / E-5)
  it("should keep rotation 90 and zoom 1.5 on the newly active video if the active video is switched", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await findVideo();
    await clickN(user, "rotate-cw", 1);
    await clickN(user, "zoom-in", 5);

    await user.click(screen.getByRole("button", { name: "select-v-9" }));

    expect(screen.getByLabelText("active-id")).not.toHaveTextContent("v-1");
    expect(screen.getByLabelText("rotation")).toHaveTextContent("90");
    expect(screen.getByLabelText("zoom")).toHaveTextContent("1.5");

    await waitFor(() => {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      expect(video?.style.transform).toContain("rotate(90deg)");
      expect(video?.style.transform).toContain("scale(1.5)");
    });
  });
});

describe("viewport transforms: no active video no-ops (AC-006)", () => {
  // behavior: every transform verb is a safe no-op with no active video and leaves defaults (AC-006 / E-1 / TC-006)
  it("should not throw and should keep transform at defaults if the verbs run with no active video", async () => {
    const user = userEvent.setup();
    renderProbe(undefined);

    await clickN(user, "rotate-cw", 1);
    await clickN(user, "cycle-fit", 1);
    await clickN(user, "zoom-in", 1);
    await clickN(user, "zoom-out", 1);
    await clickN(user, "reset-viewport", 1);

    expect(screen.getByLabelText("rotation")).toHaveTextContent("0");
    expect(screen.getByLabelText("fit")).toHaveTextContent("contain");
    expect(screen.getByLabelText("zoom")).toHaveTextContent("1");
  });

  // behavior: no transform readout appears while nothing is active (AC-006 / AC-007 / TC-006)
  it("should show no transform readout if the verbs run with no active video", async () => {
    const user = userEvent.setup();
    renderProbe(undefined);

    await clickN(user, "rotate-cw", 1);
    await clickN(user, "zoom-in", 1);

    expect(screen.queryByText(/90deg/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/1\.1x/i)).not.toBeInTheDocument();
  });
});

describe("viewport transforms: transport readout visibility (AC-007)", () => {
  // behavior: no transform readout is shown while the transform is the default (AC-007 / TC-007)
  it("should show no transform readout if the transform is the default", () => {
    renderProbe("v-1");

    expect(screen.queryByText(/deg/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/cover|fill/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/[0-9]\.[0-9]x/i)).not.toBeInTheDocument();
  });

  // behavior: a readout naming 1.1x appears once zoom leaves 1.0 (AC-007 / TC-007)
  it("should show a 1.1x readout if zoomed in once", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "zoom-in", 1);

    expect(screen.getByText(/1\.1x/i)).toBeInTheDocument();
  });

  // behavior: the readout names each non-default facet when several differ (AC-007 / Combined state)
  it("should name 90deg, cover and 1.5x if rotation, fit and zoom are all non-default", async () => {
    const user = userEvent.setup();
    renderProbe("v-1");

    await clickN(user, "rotate-cw", 1);
    await clickN(user, "cycle-fit", 1);
    await clickN(user, "zoom-in", 5);

    // The single readout span names every non-default facet together; assert the
    // combined string so it doesn't collide with the probe's per-facet outputs.
    expect(screen.getByText("90deg cover 1.5x")).toBeInTheDocument();
  });
});

describe("viewport transforms: default element state (AC-008)", () => {
  // behavior: at defaults the element is object-fit contain + rotate(0deg) scale(1) and box-filling (AC-008)
  it("should render object-fit contain, transform rotate(0deg) scale(1) and h-full w-full at defaults", async () => {
    renderProbe("v-1");

    const video = await findVideo();

    await waitFor(() => {
      expect(video.style.objectFit).toBe("contain");
      expect(video.style.transform).toContain("rotate(0deg)");
      expect(video.style.transform).toContain("scale(1)");
    });
    expect(video.className).toContain("h-full");
    expect(video.className).toContain("w-full");
  });
});
