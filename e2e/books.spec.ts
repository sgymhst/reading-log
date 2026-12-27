// 画面から API、DB までを通して確かめる(要件定義書 4-2・4-3・4-4)
// テストごとに新しいブラウザの状態になるので、持ち主は毎回別になる
import { expect, type Page, test } from "@playwright/test";

async function openForm(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "本を登録" }).click();
  await expect(page.getByRole("heading", { name: "本を登録" })).toBeVisible();
}

const rows = (page: Page) => page.locator("tbody tr");

test("登録した本は、再読み込みしても、開き直しても残る。別のブラウザには出ない", async ({ page, browser }) => {
  await openForm(page);
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByLabel("著者").fill("夏目漱石");
  await page.getByLabel("読了", { exact: true }).check();
  await page.getByLabel("読了日").fill("2026-01-02");
  await page.getByLabel("評価").selectOption("4");
  await page.getByRole("button", { name: "保存" }).click();

  const expected = ["こころ", "夏目漱石", "読了", "★★★★☆"];
  await expect(rows(page).locator("td")).toHaveText(expected);
  await page.reload();
  await expect(rows(page).locator("td")).toHaveText(expected);

  // 閉じて開き直す: 期限つきで残る cookie だけを、新しいブラウザの状態に引き継ぐ
  const state = await page.context().storageState();
  const reopened = await browser.newContext({
    storageState: { ...state, cookies: state.cookies.filter((cookie) => cookie.expires > 0) },
  });
  const again = await reopened.newPage();
  await again.goto("/");
  await expect(rows(again).locator("td")).toHaveText(expected);
  await reopened.close();

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto("/");
  await expect(stranger.getByText("まだ記録がありません")).toBeVisible();
  await other.close();
});

test("条件に合わない入力は理由が出て、入力が残り、登録されない", async ({ page }) => {
  await openForm(page);
  await page.getByLabel("著者").fill("夏目漱石");
  await page.getByLabel("読了", { exact: true }).check();
  // 最初の欄だけを入れた、中途半端な日付(本物のブラウザの日付欄で確かめる)
  // 欄の並びはブラウザの言語で変わるので、1文字だけ打つ
  await page.getByLabel("読了日").pressSequentially("1");
  await page.getByRole("button", { name: "保存" }).click();

  await expect(page.getByLabel("タイトル（必須）")).toHaveAccessibleDescription("タイトルを入力してください");
  await expect(page.getByLabel("読了日")).toHaveAccessibleDescription("読了日は正しい日付を入力してください");
  await expect(page.getByLabel("著者")).toHaveValue("夏目漱石");

  await page.goto("/");
  await expect(page.getByText("まだ記録がありません")).toBeVisible();
});
