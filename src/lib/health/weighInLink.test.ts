import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { newWeighInAddress } from "./weighInLink";

describe("newWeighInAddress", () => {
  it("l'empreinte est celle de la clé que porte l'adresse", async () => {
    const { address, keyHash } = await newWeighInAddress();
    const key = address.split("/").pop()!;
    expect(address).toMatch(/^https:\/\/.+\/functions\/v1\/receive-weigh-in\/[0-9a-f]{48}$/);
    expect(keyHash).toBe(createHash("sha256").update(key).digest("hex"));
  });

  it("deux adresses ne se ressemblent jamais", async () => {
    const [a, b] = await Promise.all([newWeighInAddress(), newWeighInAddress()]);
    expect(a.address).not.toBe(b.address);
  });
});
