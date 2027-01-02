import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { newPersonalAddress } from "./personalAddress";

describe("newPersonalAddress", () => {
  it.each(["receive-weigh-in", "receive-scan", "receive-activity"] as const)(
    "%s : l'empreinte est celle de la clé que porte l'adresse",
    async (receiver) => {
      const { address, keyHash } = await newPersonalAddress(receiver);
      const key = address.split("/").pop()!;
      expect(address).toMatch(/^https:\/\/.+\/functions\/v1\/[a-z-]+\/[0-9a-f]{48}$/);
      expect(address).toContain(`/${receiver}/`);
      expect(keyHash).toBe(createHash("sha256").update(key).digest("hex"));
    },
  );

  it("deux adresses ne se ressemblent jamais", async () => {
    const [a, b] = await Promise.all([
      newPersonalAddress("receive-scan"),
      newPersonalAddress("receive-scan"),
    ]);
    expect(a.address).not.toBe(b.address);
  });
});
