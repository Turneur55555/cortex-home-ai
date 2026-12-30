// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useDictation } from "./useDictation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Le micro de Safari, piloté par le test. */
class FakeRecognition {
  static last: FakeRecognition;
  onstart?: () => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
  onresult?: (event: unknown) => void;
  abort = vi.fn();
  stop = () => this.onend?.();
  start = () => {
    FakeRecognition.last = this;
    this.onstart?.();
  };
  say = (...parts: string[]) =>
    this.onresult?.({ results: parts.map((transcript) => [{ transcript }]) });
}

const onHeard = vi.fn();
const onDeaf = vi.fn();
let dictation: ReturnType<typeof useDictation>;
let root: Root;
function Mic({ startsNow }: { startsNow?: boolean }) {
  dictation = useDictation(onHeard, onDeaf, startsNow);
  return null;
}
const show = (startsNow = false) => act(async () => root.render(<Mic startsNow={startsNow} />));

beforeEach(() => {
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useDictation", () => {
  it("rend toute la phrase à la fin de l'écoute, même sans résultat « final »", async () => {
    await show();
    act(() => dictation.start());
    expect(dictation.listening).toBe(true);
    act(() => FakeRecognition.last.say("du poulet"));
    act(() => FakeRecognition.last.say("du poulet", "et du riz"));
    expect(dictation.text).toBe("du poulet et du riz");
    expect(onHeard).not.toHaveBeenCalled();
    act(() => dictation.stop());
    expect(onHeard).toHaveBeenCalledExactlyOnceWith("du poulet et du riz");
    expect(dictation.listening).toBe(false);
  });

  it("ouvert pour parler : il écoute tout de suite", async () => {
    await show(true);
    expect(dictation.listening).toBe(true);
  });

  it("un silence n'est pas une panne ; un micro refusé, si", async () => {
    await show(true);
    act(() => FakeRecognition.last.onerror?.({ error: "no-speech" }));
    act(() => FakeRecognition.last.onend?.());
    expect(onDeaf).not.toHaveBeenCalled();
    act(() => dictation.start());
    act(() => FakeRecognition.last.onerror?.({ error: "service-not-allowed" }));
    act(() => FakeRecognition.last.onend?.());
    expect(onDeaf).toHaveBeenCalledTimes(1);
    expect(onHeard).not.toHaveBeenCalled();
  });

  it("sans reconnaissance vocale dans ce navigateur : il le dit", async () => {
    vi.stubGlobal("SpeechRecognition", undefined);
    await show();
    act(() => dictation.start());
    expect(onDeaf).toHaveBeenCalledTimes(1);
  });

  it("quitter l'écran coupe le micro, sans rien envoyer", async () => {
    await show(true);
    const mic = FakeRecognition.last;
    act(() => mic.say("du riz"));
    await act(async () => root.unmount());
    expect(mic.abort).toHaveBeenCalledTimes(1);
    mic.onend?.();
    expect(onHeard).not.toHaveBeenCalled();
    root = createRoot(document.createElement("div"));
  });
});

it("le site laisse le micro à la dictée : l'en-tête qui l'interdisait la coupait dans Chrome", () => {
  const server = readFileSync(resolve(process.cwd(), "src/start.ts"), "utf-8");
  expect(server).toMatch(/"Permissions-Policy": "[^"]*microphone=\(self\)/);
});
