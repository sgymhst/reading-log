// 編集の後の戻るボタン。同じ詳細が履歴に2つ並ばないようにする
import { expect, type Page, test } from "@playwright/test";

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

// 本を登録して、一覧 → 詳細 と進んだ状態にする
async function openDetail(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "本を登録" }).click();
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(heading(page, "こころ")).toBeVisible();
  await page.getByRole("link", { name: "一覧へ戻る" }).click();
  await page.getByRole("link", { name: "こころ" }).click();
  await expect(heading(page, "こころ")).toBeVisible();
  return page.url();
}

async function editTitle(page: Page, title: string) {
  await page.getByRole("link", { name: "編集" }).click();
  await page.getByLabel("タイトル（必須）").fill(title);
}

async function expectList(page: Page) {
  await expect(page).toHaveURL("/");
  await expect(heading(page, "読書記録")).toBeVisible();
}

test("保存の後は新しい内容の詳細が出て、戻る1回で一覧に戻る", async ({ page }) => {
  const detailUrl = await openDetail(page);
  await editTitle(page, "坊っちゃん");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(detailUrl);
  await expect(heading(page, "坊っちゃん")).toBeVisible();
  await page.goBack();
  await expectList(page);
});

test("取り消しの後は、戻る1回で一覧に戻る", async ({ page }) => {
  const detailUrl = await openDetail(page);
  await editTitle(page, "取り消す題名");
  await page.getByRole("button", { name: "取り消し" }).click();
  await page.getByRole("button", { name: "破棄する" }).click();
  await expect(page).toHaveURL(detailUrl);
  await expect(heading(page, "こころ")).toBeVisible();
  await page.goBack();
  await expectList(page);
});

test("編集して削除した後に戻っても、消した本の画面は出ない", async ({ page }) => {
  await openDetail(page);
  await editTitle(page, "坊っちゃん");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(heading(page, "坊っちゃん")).toBeVisible();
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expectList(page);
  await page.goBack();
  await expectList(page);
  await expect(page.getByText("記録が見つかりません")).toHaveCount(0);
});

test("編集画面を再読み込みしてから保存しても、戻る1回で一覧に戻る", async ({ page }) => {
  await openDetail(page);
  await page.getByRole("link", { name: "編集" }).click();
  await expect(page.getByLabel("タイトル（必須）")).toHaveValue("こころ");
  await page.reload();
  await page.getByLabel("タイトル（必須）").fill("坊っちゃん");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(heading(page, "坊っちゃん")).toBeVisible();
  await page.goBack();
  await expectList(page);
});

test("編集の URL を直接開いても、保存すると詳細に移る", async ({ page, context }) => {
  const detailUrl = await openDetail(page);
  const direct = await context.newPage();
  await direct.goto(`${detailUrl}/edit`);
  await direct.getByLabel("タイトル（必須）").fill("坊っちゃん");
  await direct.getByRole("button", { name: "保存" }).click();
  await expect(direct).toHaveURL(detailUrl);
  await expect(heading(direct, "坊っちゃん")).toBeVisible();
});
