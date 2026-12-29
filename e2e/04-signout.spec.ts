import { test, expect } from "@playwright/test";
import { ensureLoggedIn } from "./helpers";

test.describe("Déconnexion", () => {
  test("déconnecte l'utilisateur et redirige vers /login", async ({ page }) => {
    await ensureLoggedIn(page);

    await page.getByTestId("nav-corps").click();
    await expect(page).toHaveURL(/\/corps/);

    await page.getByRole("link", { name: "Réglages" }).click();
    await page.getByTestId("signout-btn").click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
    await expect(page.getByTestId("auth-submit")).toBeVisible();
  });
});
