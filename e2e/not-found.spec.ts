// 存在しない URL は日本語の画面になり、一覧に戻れる
import { expect, test } from "@playwright/test";

for (const path of ["/nothing", "/books/1/nothing"]) {
  test(`${path} は「ページが見つかりません」と出て、一覧に戻れる`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "ページが見つかりません" })).toBeVisible();
    await page.getByRole("link", { name: "一覧へ戻る" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "読書記録" })).toBeVisible();
  });
}
