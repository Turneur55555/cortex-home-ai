import { test, expect } from "@playwright/test";
import { ensureLoggedIn } from "./helpers";

test.describe("Navigation principale", () => {
  test.beforeEach(async ({ page }) => {
    await ensureLoggedIn(page);
  });

  test("navigue entre les 4 onglets de la barre du bas", async ({ page }) => {
    await page.getByTestId("nav-seances").click();
    await expect(page).toHaveURL(/\/seances/);

    await page.getByTestId("nav-nutrition").click();
    await expect(page).toHaveURL(/\/nutrition/);

    await page.getByTestId("nav-corps").click();
    await expect(page).toHaveURL(/\/corps/);

    await page.getByTestId("nav-home").click();
    await expect(page).toHaveURL(/\/$/);
  });
});
