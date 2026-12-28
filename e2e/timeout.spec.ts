// サーバーから返事が無いときは、10秒で打ち切って知らせる
import { expect, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // テストを待たせないように、10秒の打ち切りだけを2秒に縮める。他の値で打ち切ると、縮まらずに落ちる
  await page.addInitScript(() => {
    const original = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => original(ms === 10_000 ? 2_000 : ms);
  });
});

// 返事を返さない。method の違う呼び出しは、そのままサーバーに届ける
const stall = (page: Page, method: string) =>
  page.route("**/api/books**", (route) => (route.request().method() === method ? undefined : route.continue()));

async function register(page: Page) {
  await page.goto("/books/new");
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();
}

// Next.js も role="alert" の要素を持つので、文言で絞る
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

test("登録の返事が無ければ、知らせて、入力を残し、もう一度押せる", async ({ page }) => {
  await page.goto("/books/new");
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByLabel("感想メモ").fill("長い感想");
  await stall(page, "POST");
  await page.getByRole("button", { name: "保存" }).click();

  await expect(alert(page, "保存できませんでした。")).toBeVisible();
  await expect(page.getByLabel("タイトル（必須）")).toHaveValue("こころ");
  await expect(page.getByLabel("感想メモ")).toHaveValue("長い感想");
  await expect(page.getByRole("button", { name: "保存" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "取り消し" })).toBeEnabled();
});

test("編集の返事が無ければ、知らせて、入力を残す", async ({ page }) => {
  await register(page);
  await page.getByRole("link", { name: "編集" }).click();
  await page.getByLabel("感想メモ").fill("書き足し");
  await stall(page, "PUT");
  await page.getByRole("button", { name: "保存" }).click();

  await expect(alert(page, "保存できませんでした。")).toBeVisible();
  await expect(page.getByLabel("感想メモ")).toHaveValue("書き足し");
  await expect(page.getByRole("button", { name: "保存" })).toBeEnabled();
});

test("削除の返事が無ければ、知らせて、もう一度削除できる", async ({ page }) => {
  await register(page);
  await stall(page, "DELETE");
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "削除する" }).click();

  await expect(alert(page, "削除できませんでした。")).toBeVisible();
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "削除する" })).toBeEnabled();
});

test("一覧と詳細の読み込みで返事が無ければ、知らせて、再読み込みできる", async ({ page }) => {
  await register(page);
  const detailUrl = page.url();

  for (const [url, loaded] of [
    ["/", page.getByRole("link", { name: "こころ" })],
    [detailUrl, page.getByRole("heading", { level: 1, name: "こころ" })],
  ] as const) {
    await stall(page, "GET");
    await page.goto(url);
    await expect(alert(page, "読み込めませんでした。")).toBeVisible();
    // 返事が戻れば、ボタンで読み直せる
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "再読み込み" }).click();
    await expect(loaded).toBeVisible();
  }
});
