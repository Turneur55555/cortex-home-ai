import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_THEME, glowShadow, relief, ringInset, surfaceShadow } from "./appTheme";

const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf-8");
const token = (name: string) => css.match(new RegExp(`\\n  ${name}: ([^;]+);`))?.[1];

describe("appTheme — un seul or, dans styles.css et dans les styles inline", () => {
  it("les teintes du module sont celles des tokens CSS", () => {
    expect(token("--primary")).toBe(APP_THEME.primary);
    expect(token("--primary-glow")).toBe(APP_THEME.secondary);
    expect(token("--primary-glow-soft")?.replace(/\s/g, "")).toBe(APP_THEME.glow);
    expect(token("--ring")).toBe(APP_THEME.primary);
  });

  it("une ombre a toujours quatre longueurs, et jamais de flou négatif", () => {
    expect(glowShadow("red", 0, 20, -12)).toBe("0 0px 20px -12px red");
    expect(glowShadow("red", 4, -3, 0)).toBe("0 4px 0px 0px red");
  });

  it("liseré, surface et relief se composent sans réassemblage à la main", () => {
    expect(ringInset("#ca8a04")).toBe("inset 0 0 0 1px #ca8a0430");
    expect(surfaceShadow(APP_THEME, { y: 1, blur: 2, spread: 3 })).toBe(
      `inset 0 0 0 1px #ca8a0430, 0 1px 2px 3px ${APP_THEME.glow}`,
    );
    expect(relief(APP_THEME, 0.16)).toContain("#fffbeb29");
  });
});
