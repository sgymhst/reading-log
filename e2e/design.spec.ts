// 夜の水槽のデザイン(画面設計書 7章)。水槽の置き方、動きを減らす設定、横のはみ出し
import { expect, type Page, test } from "@playwright/test";

const tankHeight = async (page: Page) => (await page.locator(".tank").boundingBox())?.height;
const overflows = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
// 区切りの無い長いタイトル
const longTitle = "a".repeat(255);

async function register(page: Page, title: string) {
  await page.goto("/books/new");
  await page.getByLabel("タイトル（必須）").fill(title);
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

test("水槽は、一覧では大きく、他の画面では低く出る", async ({ page }) => {
  await register(page, "こころ");
  await expect.poll(() => tankHeight(page)).toBe(110);
  await page.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { name: "本を編集" })).toBeVisible();
  await expect.poll(() => tankHeight(page)).toBe(110);
  // 画面を移る操作でも、高さが切り替わる
  await page.goto("/");
  await expect.poll(() => tankHeight(page)).toBe(220);
  await page.getByRole("link", { name: "本を登録" }).click();
  await expect.poll(() => tankHeight(page)).toBe(110);
  await page.goto("/nothing");
  await expect.poll(() => tankHeight(page)).toBe(110);
});

test("動きを減らす設定では、水槽が止まる", async ({ page }) => {
  const moving = () =>
    page.locator(".tank .swim, .tank .bubble, .tank .sway").evaluateAll((items) => items.map((item) => getComputedStyle(item).animationName));
  await page.goto("/");
  await expect(page.locator(".tank .bubble")).toHaveCount(10);
  expect(await moving()).toContain("sway");
  expect(await moving()).not.toContain("none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stopped = await moving();
  expect(stopped.length).toBeGreaterThan(0);
  expect(stopped.every((name) => name === "none")).toBe(true);
});

test("画面の面は最大960pxで、長いタイトルでも横にはみ出さない", async ({ page }) => {
  await register(page, longTitle);
  expect((await page.locator(".screen").boundingBox())?.width).toBe(960);
  expect(await overflows(page)).toBe(false);
  await page.getByRole("button", { name: "削除", exact: true }).click();
  const dialog = page.getByRole("dialog");
  expect(await dialog.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page.getByRole("link", { name: "一覧へ戻る" }).click();
  await expect(page.getByRole("link", { name: longTitle })).toBeVisible();
  expect(await overflows(page)).toBe(false);
});
