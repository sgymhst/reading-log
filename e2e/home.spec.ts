import { expect, test } from "@playwright/test";

test("トップページが開き、見出しが表示される", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("読書記録");
  await expect(page.getByRole("heading", { level: 1, name: "読書記録" })).toBeVisible();
  // 試用版の注意は AWS 向けのビルドだけに出す。Vercel と同じ作りのここには出ない
  await expect(page.getByText("試用版です")).toHaveCount(0);
});

test("一覧を開いたときの読み込みは1回", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/books") requests.push(request.method());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual(["GET"]);
});
