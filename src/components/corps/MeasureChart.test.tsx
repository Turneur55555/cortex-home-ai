// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MeasureChart } from "./MeasureChart";

const TODAY = "2026-04-30";
const at = (date: string, value: number) => ({ date, value });

function draw(values: Array<{ date: string; value: number }>) {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(
    <MeasureChart name="Poids" unit="kg" values={values} today={TODAY} />,
  );
  const texts = Array.from(box.querySelectorAll("svg text")).map((t) => t.textContent);
  return { box, texts };
}

describe("MeasureChart — chaque mesure à sa date", () => {
  it("un mois de silence prend la place d'un mois, pas celle d'un jour", () => {
    // 1er mars, 2 mars, puis plus rien jusqu'au 30 avril : 60 jours d'axe.
    const { box } = draw([at("2026-03-01", 81), at("2026-03-02", 80), at(TODAY, 82)]);
    const [first, second] = box
      .querySelector("path:not([stroke-dasharray])")!
      .getAttribute("d")!
      .match(/[\d.]+/g)!
      .map(Number)
      .filter((_, i) => i % 2 === 0);
    expect(first).toBe(30);
    expect(second - first).toBeCloseTo((312 - 30) / 60, 0);
  });

  it("le silence se trace en pointillé, et la légende le dit", () => {
    const { box } = draw([at("2026-03-01", 81), at("2026-03-02", 80), at(TODAY, 82)]);
    expect(box.querySelectorAll("path[stroke-dasharray]")).toHaveLength(1);
    expect(box.textContent).toContain("En pointillé : deux semaines ou plus sans mesure.");
  });

  it("des pesées régulières : un seul trait plein, aucune légende", () => {
    const { box } = draw([at("2026-04-10", 81), at("2026-04-20", 80), at(TODAY, 80.5)]);
    expect(box.querySelectorAll("path")).toHaveLength(1);
    expect(box.textContent).not.toContain("pointillé");
  });

  it("aucune date répétée, même avec plusieurs pesées par semaine", () => {
    const { texts } = draw([
      at("2026-02-03", 84),
      at("2026-02-04", 83.6),
      at("2026-02-05", 83.8),
      at(TODAY, 80),
    ]);
    const dates = texts.filter((text) => /févr|mars|avr|auj/.test(text!));
    expect(dates).toEqual(["3 févr.", "mars", "avr.", "auj."]);
  });

  it("une semaine se lit au demi-kilo, sans repère sous le point le plus bas", () => {
    const { texts } = draw([at("2026-04-26", 80.3), at("2026-04-27", 80.1), at(TODAY, 80.9)]);
    expect(texts).toEqual(expect.arrayContaining(["80,5", "81", "80,1 le 27 avril"]));
    expect(texts).not.toContain("80");
  });

  it("une seule pesée ne fait pas une courbe", () => {
    expect(draw([at(TODAY, 80)]).box.innerHTML).toBe("");
  });
});
