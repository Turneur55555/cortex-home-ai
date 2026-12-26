// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { ExerciseListBrowser } from "./ExerciseListBrowser";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = [
  { id: "1", name: "Curl incliné haltères", group: "Biceps" },
  {
    id: "2",
    name: "Développé assis machine",
    group: "Pectoraux",
    keywords: ["Machine Chest Press"],
  },
  { id: "3", name: "Rowing haltères buste penché", group: "Dos" },
];

function found(query: string) {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() =>
    root.render(
      <ExerciseListBrowser
        items={items}
        query={query}
        onQueryChange={() => undefined}
        onRowTap={() => undefined}
      />,
    ),
  );
  const names = [...container.querySelectorAll("li")].map((li) => li.textContent);
  act(() => root.unmount());
  return names;
}

it("la recherche accepte les mots dans le désordre, sans accent, et les noms anglais", () => {
  expect(found("")).toHaveLength(3);
  expect(found("haltere curl")).toEqual(["Curl incliné haltères"]);
  expect(found("chest press")).toEqual(["Développé assis machine"]);
  expect(found("dos haltères")).toEqual(["Rowing haltères buste penché"]);
  expect(found("curl barre")).toEqual([]);
});
