import { describe, expect, it } from "vitest";
import { groupForCategory, groupFromName } from "./strengthGroups";

describe("groupes musculaires", () => {
  it("la catégorie du référentiel décide (accents et casse ignorés)", () => {
    expect(groupForCategory("Pectoraux")).toBe("pec");
    expect(groupForCategory("Épaules")).toBe("epaules");
    expect(groupForCategory("Avant-bras")).toBe("bras");
    expect(groupForCategory("Fessiers")).toBe("jambes");
    expect(groupForCategory("Abdominaux")).toBeNull();
    expect(groupForCategory(null)).toBeNull();
  });

  it("repli par le nom pour une référence sans catégorie (cas réels de novembre 2026)", () => {
    expect(groupFromName("Curl inversé circle")).toBe("bras");
    expect(groupFromName("Extension triceps au-dessus de la tête")).toBe("bras");
    expect(groupFromName("Pushdown corde")).toBe("bras");
    expect(groupFromName("Wrist curl à la poulie basse")).toBe("bras");
    expect(groupFromName("Leg extension")).toBe("jambes");
    expect(groupFromName("Chest press")).toBe("pec");
    expect(groupFromName("Shoulder press")).toBe("epaules");
    expect(groupFromName("Tirage horizontal assis poitrine")).toBe("dos");
    expect(groupFromName("Gainage")).toBeNull();
  });
});
