import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askGemini } from "./ai.ts";

const send = vi.fn<() => Promise<Response>>();
const refuse = (status: number) => async () => new Response("refus", { status });
const reply = async () => Response.json({ choices: [{ message: { content: "Voilà" } }] });

/** La réponse, ou l'erreur, sans vraiment attendre entre deux essais. */
async function ask() {
  const answer = askGemini({ messages: [{ role: "user", content: "?" }] }, "cle").catch((e) => e);
  await vi.runAllTimersAsync();
  return answer;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", send.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("askGemini", () => {
  it("service débordé : réessaie, et rend la réponse", async () => {
    send.mockImplementationOnce(refuse(503)).mockImplementationOnce(refuse(503));
    send.mockImplementation(reply);
    expect(await ask()).toEqual({ content: "Voilà" });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("toujours débordé : le dit au bout de quatre essais", async () => {
    send.mockImplementation(refuse(503));
    expect(await ask()).toMatchObject({
      status: 502,
      message: "Le service d'analyse IA est temporairement indisponible. Réessaie.",
    });
    expect(send).toHaveBeenCalledTimes(4);
  });

  it.each([400, 402, 429])("un refus %i se répéterait : un seul essai", async (status) => {
    send.mockImplementation(refuse(status));
    expect(await ask()).toBeInstanceOf(Error);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
