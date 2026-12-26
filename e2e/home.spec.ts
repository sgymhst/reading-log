import { expect, test } from "@playwright/test";

test("トップページが開き、見出しが表示される", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("読書記録");
  await expect(page.getByRole("heading", { level: 1, name: "読書記録" })).toBeVisible();
});
