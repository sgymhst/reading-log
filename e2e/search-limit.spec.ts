// 長すぎる検索語。URL がサーバーの上限を超えないように、検索欄は100文字まで
import { expect, test } from "@playwright/test";

test("長い文章を貼って検索しても、100文字で検索されて、アプリの画面のまま", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox", { name: "検索" });
  // ひらがなは URL で1文字が9バイトになり、2000文字だと上限を超える
  await box.fill("あ".repeat(2000));
  await box.press("Enter");

  await expect(page.getByText("該当する本がありません")).toBeVisible();
  await expect(box).toHaveValue("あ".repeat(100));
  expect(new URL(page.url()).searchParams.get("q")).toBe("あ".repeat(100));
});
