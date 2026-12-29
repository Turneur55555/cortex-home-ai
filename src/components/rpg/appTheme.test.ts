import { readdirSync, readFileSync } from "node:fs";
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

  // Un gris écrit `oklch(L 0 0)` porte la teinte 0, le rouge : mélangé en oklch, il tire l'or vers le
  // bordeaux (toutes les cartes de l'app, corrigé le 26/12/2026). En oklab, un gris n'a pas de teinte.
  it("l'or ne se mélange jamais à un gris en oklch", () => {
    const components = resolve(process.cwd(), "src/components");
    const sources = (readdirSync(components, { recursive: true }) as string[])
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => readFileSync(resolve(components, file), "utf-8"));
    expect(sources.length).toBeGreaterThan(100);
    for (const source of [css, ...sources]) {
      expect(source).not.toMatch(/color-mix\(in oklch,[^;`]*oklch\([\d.]+ 0 0/);
    }
    expect(token("--card")).toContain("in oklab");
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
