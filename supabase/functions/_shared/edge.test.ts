import { describe, expect, it } from "vitest";
import { newPersonalAddress } from "../../../src/lib/health/personalAddress.ts";
import { addressKeyHash } from "./edge.ts";

describe("addressKeyHash — la clé d'une adresse personnelle", () => {
  it("le serveur retrouve l'empreinte que l'app a enregistrée", async () => {
    const { address, keyHash } = await newPersonalAddress("receive-scan");
    expect(await addressKeyHash(new Request(address, { method: "POST" }))).toBe(keyHash);
    // Supabase appelle la fonction par son seul nom, sans « /functions/v1 ».
    const inside = address.replace(/^.*(\/receive-scan\/)/, "http://interne$1");
    expect(await addressKeyHash(new Request(inside))).toBe(keyHash);
  });
});
