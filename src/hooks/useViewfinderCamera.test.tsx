// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ readProductCode: vi.fn() }));
vi.mock("@/lib/camera/productCode", () => ({ readProductCode: h.readProductCode }));
vi.mock("@/lib/camera/frame", () => ({ smallCopy: () => ({}) }));

import { useViewfinderCamera } from "./useViewfinderCamera";

/** Une caméra d'iPhone : chaque piste sait si elle filme encore. */
function fakeStream(torch = false) {
  const track = {
    live: true,
    stop: () => void (track.live = false),
    getCapabilities: () => ({ torch }),
    applyConstraints: vi.fn(async (_: MediaTrackConstraints) => {}),
  };
  return {
    track,
    stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream,
  };
}

const getUserMedia = vi.fn();
const onCode = vi.fn();
let camera: ReturnType<typeof useViewfinderCamera>;
let root: Root;
function Viewfinder({ wanted, scanning = false }: { wanted: boolean; scanning?: boolean }) {
  camera = useViewfinderCamera(wanted, scanning ? onCode : null);
  return <video ref={camera.videoRef} />;
}
const show = (wanted: boolean, scanning = false) =>
  act(async () => root.render(<Viewfinder wanted={wanted} scanning={scanning} />));
const leave = (visibility: "hidden" | "visible") =>
  act(async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
    document.dispatchEvent(new Event("visibilitychange"));
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  HTMLMediaElement.prototype.play = async () => {};
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
    get: () => 4,
    configurable: true,
  });
  Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", {
    get: () => 1080,
    configurable: true,
  });
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const mock of [getUserMedia, onCode, h.readProductCode]) mock.mockReset();
});

describe("useViewfinderCamera", () => {
  it("s'allume à la demande, sans le micro, et s'éteint quand on n'en veut plus", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    await show(false);
    expect(getUserMedia).not.toHaveBeenCalled();
    await show(true);
    expect(getUserMedia.mock.lastCall?.[0]).toMatchObject({ audio: false });
    expect(camera.state).toBe("live");
    await show(false);
    expect(track.live).toBe(false);
    expect(camera.state).toBe("off");
  });

  it("s'éteint dans une autre app et se rallume au retour", async () => {
    const first = fakeStream();
    const second = fakeStream();
    getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    await show(true);
    await leave("hidden");
    expect(first.track.live).toBe(false);
    await leave("visible");
    expect(camera.state).toBe("live");
    expect(second.track.live).toBe(true);
  });

  it("acceptée après qu'on a quitté l'écran, elle ne reste pas allumée", async () => {
    const { stream, track } = fakeStream();
    let accept = (_: MediaStream) => {};
    getUserMedia.mockReturnValue(new Promise<MediaStream>((resolve) => (accept = resolve)));
    await show(true);
    await show(false);
    await act(async () => accept(stream));
    expect(track.live).toBe(false);
  });

  it("refusée, ou absente de l'appareil : elle le dit", async () => {
    getUserMedia.mockRejectedValue(new DOMException("non", "NotAllowedError"));
    await show(true);
    expect(camera.state).toBe("refused");
    await show(false);
    vi.stubGlobal("navigator", {});
    await show(true);
    expect(camera.state).toBe("refused");
  });

  it("un code-barres compte quand il est lu deux fois de suite", async () => {
    getUserMedia.mockResolvedValue(fakeStream().stream);
    h.readProductCode
      .mockResolvedValueOnce("111")
      .mockResolvedValueOnce("3017620422003")
      .mockResolvedValueOnce(null)
      .mockResolvedValue("3017620422003");
    await show(true, true);
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(onCode).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(300));
    expect(onCode).toHaveBeenCalledWith("3017620422003");
    onCode.mockClear();
    await show(true, false);
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(onCode).not.toHaveBeenCalled();
  });

  it("la lampe ne se propose que si l'appareil en prête une", async () => {
    getUserMedia.mockResolvedValue(fakeStream().stream);
    await show(true);
    expect(camera.lamp).toBeNull();
    await show(false);
    const { stream, track } = fakeStream(true);
    getUserMedia.mockResolvedValue(stream);
    await show(true);
    expect(camera.lamp).toBe(false);
    await act(async () => camera.toggleLamp());
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(camera.lamp).toBe(true);
  });
});
