import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

import { callFunction } from "./callFunction";

const refused = (status: number, body: string) => ({
  data: null,
  error: new FunctionsHttpError(new Response(body, { status })),
});

beforeEach(() => invoke.mockReset());

describe("callFunction", () => {
  it("rend la réponse de la fonction", async () => {
    invoke.mockResolvedValue({ data: { items: [1] }, error: null });
    await expect(callFunction("scan-meal", { image: "x" })).resolves.toEqual({ items: [1] });
    expect(invoke).toHaveBeenCalledWith("scan-meal", { body: { image: "x" } });
  });

  it("lève l'erreur annoncée dans une réponse 200", async () => {
    invoke.mockResolvedValue({ data: { error: "Limite atteinte." }, error: null });
    await expect(callFunction("scan-meal", {}, "Repli")).rejects.toThrow("Limite atteinte.");
  });

  it("lève le message et le code d'une réponse en échec", async () => {
    invoke.mockResolvedValue(refused(403, JSON.stringify({ error: "Accès réservé." })));
    await expect(callFunction("scan-meal", {}, "Repli")).rejects.toMatchObject({
      message: "Accès réservé.",
      status: 403,
    });
  });

  it("sans message exploitable : le repli, sinon l'erreur technique", async () => {
    invoke.mockResolvedValue(refused(500, "<html>"));
    await expect(callFunction("scan-meal", {}, "Repli")).rejects.toMatchObject({
      message: "Repli",
      status: 500,
    });
    invoke.mockResolvedValue({
      data: null,
      error: new FunctionsFetchError(new Error("hors ligne")),
    });
    await expect(callFunction("scan-meal", {}, "Repli")).rejects.toThrow("Repli");
    await expect(callFunction("scan-meal", {})).rejects.toThrow(/Failed to send a request/);
  });
});
