// 水槽の育ち方と汚れ方を、画面から確かめる(画面設計書 7-1)
import { expect, type Page, test } from "@playwright/test";

const items = (page: Page) => page.locator(".tank [data-item]");
const fish = (page: Page) => page.locator(".tank [data-fish]");

// 画面と同じ cookie で、API から読了の本を登録する
async function addDone(page: Page, count: number) {
  for (let i = 1; i <= count; i++) {
    const response = await page.request.post("/api/books", {
      data: { title: `本${i}`, author: null, genre: null, publisher: null, status: "done", finished_on: null, rating: null, memo: null },
    });
    expect(response.status()).toBe(201);
  }
}

test("読了の登録と削除が、再読み込みしなくても水槽に反映される", async ({ page }) => {
  await addDone(page, 2);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "本2" })).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  await expect(fish(page)).toHaveCount(1);

  await page.getByRole("link", { name: "本を登録" }).click();
  await page.getByLabel("タイトル（必須）").fill("3冊目");
  await page.getByLabel("読了", { exact: true }).check();
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.locator('.tank [data-item="stone"]')).toHaveCount(1);

  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "削除する" }).click();
  await expect(page.getByRole("link", { name: "本2" })).toBeVisible();
  await expect(items(page)).toHaveCount(0);
});

test("読了を20冊にすると、魚は4色、小物は5種類になる", async ({ page }) => {
  await addDone(page, 20);
  await page.goto("/");
  await expect(fish(page)).toHaveCount(4);
  await expect(items(page)).toHaveCount(5);
});

test("竜宮城は、読了29冊では出ず、30冊で出る", async ({ page }) => {
  const palace = page.locator('.tank [data-item="palace"]');
  await addDone(page, 29);
  await page.goto("/");
  await expect(items(page)).toHaveCount(5);
  await expect(palace).toHaveCount(0);
  await addDone(page, 1);
  await page.reload();
  await expect(palace).toHaveCount(1);
});

test("最後の記録から日がたつと、水槽が汚れる", async ({ page }) => {
  await addDone(page, 1);
  const tank = page.locator(".tank");
  for (const [days, dirt] of [[0, "0"], [15, "1"], [31, "2"]] as const) {
    // ブラウザの時計だけを先に進める
    await page.clock.setFixedTime(Date.now() + days * 24 * 60 * 60 * 1000);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "本1" })).toBeVisible();
    await expect(tank).toHaveAttribute("data-dirt", dirt);
  }
});

test("水槽の記録を読み込めなくても、最初の水槽が出て、画面は使える", async ({ page }) => {
  await addDone(page, 3);
  await page.goto("/books/new");
  await expect(page.locator('.tank [data-item="stone"]')).toHaveCount(1);
  await page.route("**/api/books", (route) => (route.request().method() === "GET" ? route.abort() : route.continue()));
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  await expect(fish(page)).toHaveCount(1);
});

test("動きを減らす設定では、増えた魚も止まる", async ({ page }) => {
  await addDone(page, 20);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(fish(page)).toHaveCount(4);
  const names = await fish(page)
    .locator("g")
    .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).animationName));
  expect(names).toEqual(["none", "none", "none", "none"]);
});
