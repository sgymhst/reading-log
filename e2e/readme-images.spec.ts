// README に載せる水槽の画像を撮る。README_IMAGES=1 のときだけ動かし、docs/images を上書きする
// 撮る前に、画面の水槽が狙った状態になっていることを確かめる
import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.README_IMAGES, "画像を撮り直すときだけ実行する");

const DAY = 24 * 60 * 60 * 1000;

// 画面と同じ cookie で、API から読了の本を登録する
async function addDone(page: Page, count: number) {
  for (let i = 1; i <= count; i++) {
    const response = await page.request.post("/api/books", {
      data: { title: `本${i}`, author: null, genre: null, publisher: null, status: "done", finished_on: null, rating: null, memo: null },
    });
    expect(response.status()).toBe(201);
  }
}

async function shoot(page: Page, name: string, expected: { fish: number; items: number; dirt: string }) {
  const tank = page.locator(".tank");
  await expect(tank.locator("[data-fish]")).toHaveCount(expected.fish);
  await expect(tank.locator("[data-item]")).toHaveCount(expected.items);
  await expect(tank).toHaveAttribute("data-dirt", expected.dirt);
  // 泳ぎと泡を止めて、撮り直しても同じ絵になるようにする
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tank.screenshot({ path: `docs/images/${name}.png` });
}

test("最初の水槽", async ({ page }) => {
  await page.goto("/");
  // 記録を読み込み終わってから撮る
  await expect(page.getByText("まだ記録がありません")).toBeVisible();
  await shoot(page, "tank-start", { fish: 1, items: 0, dirt: "0" });
});

test("竜宮城まで育った水槽", async ({ page }) => {
  await addDone(page, 30);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "本30" })).toBeVisible();
  await shoot(page, "tank-grown", { fish: 4, items: 6, dirt: "0" });
});

test("汚れた水槽", async ({ page }) => {
  await addDone(page, 30);
  // ブラウザの時計だけを31日先に進める
  await page.clock.setFixedTime(Date.now() + 31 * DAY);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "本30" })).toBeVisible();
  await shoot(page, "tank-dirty", { fish: 4, items: 6, dirt: "2" });
});
