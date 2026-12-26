// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ loadPoseDetector: vi.fn() }));
vi.mock("@/lib/camera/poseDetector", () => ({ loadPoseDetector: h.loadPoseDetector }));

import { useBodyCamera, type BodyCamera } from "./useBodyCamera";

/** Une caméra d'iPhone : chaque piste sait si elle filme encore. */
function fakeStream() {
  const track = new EventTarget() as EventTarget & { stop: () => void; live: boolean };
  track.live = true;
  track.stop = () => (track.live = false);
  return { track, stream: { getTracks: () => [track] } as unknown as MediaStream };
}

const getUserMedia = vi.fn();
const onOff = vi.fn();
const detector = { detect: () => null, close: vi.fn() };
let root: Root;
let camera: BodyCamera;

function Camera({ wanted }: { wanted: boolean }) {
  camera = useBodyCamera(wanted, onOff);
  return null;
}
const show = (wanted: boolean) => act(async () => root.render(<Camera wanted={wanted} />));

beforeEach(() => {
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  for (const mock of [getUserMedia, onOff, h.loadPoseDetector, detector.close]) mock.mockReset();
  h.loadPoseDetector.mockResolvedValue(detector);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe("useBodyCamera — allumée quand le joueur le demande, jamais autrement", () => {
  it("sans demande : ni caméra, ni téléchargement", async () => {
    await show(false);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(h.loadPoseDetector).not.toHaveBeenCalled();
  });

  it("à la demande : l'image et le détecteur, sans le micro ; plus demandée, tout s'arrête", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    await show(true);
    expect(getUserMedia.mock.lastCall?.[0]).toMatchObject({ audio: false });
    expect(camera).toEqual({ stream, detector });
    await show(false);
    expect(track.live).toBe(false);
    expect(detector.close).toHaveBeenCalledTimes(1);
    expect(camera).toEqual({ stream: null, detector: null });
    expect(onOff).not.toHaveBeenCalled();
  });

  it("quitter l'écran l'éteint", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    await show(true);
    await act(async () => root.unmount());
    expect(track.live).toBe(false);
    root = createRoot(document.createElement("div"));
  });

  it("acceptée après que le joueur a changé d'avis : elle ne reste pas allumée", async () => {
    const { stream, track } = fakeStream();
    let accept = (_: MediaStream) => {};
    getUserMedia.mockReturnValue(new Promise<MediaStream>((resolve) => (accept = resolve)));
    await show(true);
    await show(false);
    await act(async () => accept(stream));
    expect(track.live).toBe(false);
    expect(camera.stream).toBeNull();
  });

  it("passer dans une autre app l'éteint, sans message", async () => {
    getUserMedia.mockResolvedValue(fakeStream().stream);
    await show(true);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(onOff).toHaveBeenCalledExactlyOnceWith(null);
    vi.restoreAllMocks();
  });

  it("refusée : elle dit comment l'accepter", async () => {
    getUserMedia.mockRejectedValue(new DOMException("non", "NotAllowedError"));
    await show(true);
    expect(onOff).toHaveBeenCalledExactlyOnceWith(
      "Caméra refusée. Ferme et rouvre Icortex, puis accepte la caméra.",
    );
  });

  it("détecteur jamais chargé et pas de réseau : elle le dit", async () => {
    getUserMedia.mockResolvedValue(fakeStream().stream);
    h.loadPoseDetector.mockRejectedValue(new Error("réseau"));
    await show(true);
    expect(onOff).toHaveBeenCalledExactlyOnceWith("La caméra a besoin de réseau la première fois.");
  });

  it("refusée et hors connexion à la fois : une seule raison", async () => {
    getUserMedia.mockRejectedValue(new DOMException("non", "NotAllowedError"));
    h.loadPoseDetector.mockRejectedValue(new Error("réseau"));
    await show(true);
    expect(onOff).toHaveBeenCalledTimes(1);
  });

  it("coupée par le système (appel, autre app) : elle le dit", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    await show(true);
    track.dispatchEvent(new Event("ended"));
    expect(onOff).toHaveBeenCalledExactlyOnceWith("La caméra s'est éteinte.");
  });
});
