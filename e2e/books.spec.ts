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
  await page.getByLabel("感想メモ").fill("1行目\n<b>2行目</b>");
  await page.getByRole("button", { name: "保存" }).click();

  // 保存すると詳細に移る。再読み込みしても、改行もタグの文字もそのまま読める
  await expect(page).toHaveURL(/\/books\/\d+$/);
  const detailUrl = page.url();
  const details = page.locator("dd");
  const detailExpected = ["夏目漱石", "未入力", "未入力", "読了（2026-01-02）", "★★★★☆", "1行目\n<b>2行目</b>"];
  await expect(details).toHaveText(detailExpected, { useInnerText: true });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();
  await expect(details).toHaveText(detailExpected, { useInnerText: true });
  // toHaveText は改行を空白と同じに扱うので、画面に出る文字をそのまま比べる
  expect(await page.locator("dd.memo").innerText()).toBe("1行目\n<b>2行目</b>");
  await page.getByRole("link", { name: "一覧へ戻る" }).click();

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

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto("/");
  await expect(stranger.getByText("まだ記録がありません")).toBeVisible();
  // 詳細の URL を知っていても、他のブラウザからは読めない
  await stranger.goto(detailUrl);
  await expect(stranger.getByText("記録が見つかりません")).toBeVisible();
  await expect(stranger.getByText("こころ")).toHaveCount(0);

  // 一覧のタイトルから詳細に移れる
  await again.getByRole("link", { name: "こころ" }).click();
  await expect(again).toHaveURL(detailUrl);
  await other.close();
  await reopened.close();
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

test("削除は、キャンセルすると残り、削除すると一覧から消えて戻らない", async ({ page }) => {
  for (const title of ["残す本", "消す本"]) {
    await openForm(page);
    await page.getByLabel("タイトル（必須）").fill(title);
    await page.getByRole("button", { name: "保存" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
  const detailUrl = page.url();
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: "削除", exact: true }).click();
  await expect(dialog).toContainText("『消す本』を削除しますか？");
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "消す本" })).toBeVisible();

  await page.getByRole("button", { name: "削除", exact: true }).click();
  await dialog.getByRole("button", { name: "削除する" }).click();
  // 再読み込みしなくても一覧から消えていて、再読み込みしても戻らない
  await expect(page).toHaveURL("/");
  await expect(rows(page).locator("td:first-child")).toHaveText(["残す本"]);
  await page.reload();
  await expect(rows(page).locator("td:first-child")).toHaveText(["残す本"]);
  await page.goto(detailUrl);
  await expect(page.getByText("記録が見つかりません")).toBeVisible();
});

test("編集は保存すると残り、取り消すと元のまま。別のブラウザからは開けない", async ({ page, browser }) => {
  await openForm(page);
  await page.getByLabel("タイトル（必須）").fill("こころ");
  await page.getByLabel("読了", { exact: true }).check();
  await page.getByLabel("読了日").fill("2026-01-02");
  await page.getByLabel("感想メモ").fill("1行目\n2行目");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();
  const details = page.locator("dd");
  const original = ["未入力", "未入力", "未入力", "読了（2026-01-02）", "未評価", "1行目\n2行目"];
  await expect(details).toHaveText(original, { useInnerText: true });
  const detailUrl = page.url();
  // updated_at は保存のたびに進むので、比べる対象から外す
  const read = async () => {
    const body = await (await page.request.get(detailUrl.replace("/books/", "/api/books/"))).json();
    delete body.updated_at;
    return body;
  };
  const saved = await read();

  // 何も変えずに保存しても、内容は変わらない
  await page.getByRole("link", { name: "編集" }).click();
  await expect(page.getByLabel("読了日")).toHaveValue("2026-01-02");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(detailUrl);
  await expect(details).toHaveText(original, { useInnerText: true });
  expect(await read()).toEqual(saved);

  // 取り消すと元のまま
  await page.getByRole("link", { name: "編集" }).click();
  await page.getByLabel("タイトル（必須）").fill("取り消す題名");
  await page.getByRole("button", { name: "取り消し" }).click();
  await page.getByRole("button", { name: "破棄する" }).click();
  await expect(page).toHaveURL(detailUrl);
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();

  // 保存すると、再読み込みしなくても新しい内容が出て、再読み込みしても残る
  await page.getByRole("link", { name: "編集" }).click();
  await page.getByLabel("タイトル（必須）").fill("坊っちゃん");
  await page.getByLabel("読書中").check();
  await page.getByLabel("評価").selectOption("5");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(detailUrl);
  const changed = ["未入力", "未入力", "未入力", "読書中", "★★★★★", "1行目\n2行目"];
  await expect(page.getByRole("heading", { level: 1, name: "坊っちゃん" })).toBeVisible();
  await expect(details).toHaveText(changed, { useInnerText: true });
  await page.reload();
  await expect(details).toHaveText(changed, { useInnerText: true });
  await page.getByRole("link", { name: "一覧へ戻る" }).click();
  await expect(rows(page).locator("td")).toHaveText(["坊っちゃん", "", "読書中", "★★★★★"]);

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto(`${detailUrl}/edit`);
  await expect(stranger.getByText("記録が見つかりません")).toBeVisible();
  await expect(stranger.getByRole("button", { name: "保存" })).toHaveCount(0);
  await other.close();
});

test("検索は、再読み込みや戻るボタンでも結果が残り、空にすると全件に戻る", async ({ page }) => {
  for (const [title, memo] of [["こころ", "先生の手紙"], ["坊っちゃん", "赤シャツ"]]) {
    await openForm(page);
    await page.getByLabel("タイトル（必須）").fill(title);
    await page.getByLabel("感想メモ").fill(memo);
    await page.getByRole("button", { name: "保存" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
  await page.goto("/");
  const titles = rows(page).locator("td:first-child");
  const box = page.getByRole("searchbox", { name: "検索" });
  await expect(titles).toHaveText(["坊っちゃん", "こころ"]);

  // Enter で検索する
  await box.fill("先生");
  await box.press("Enter");
  await expect(titles).toHaveText(["こころ"]);
  await page.reload();
  await expect(titles).toHaveText(["こころ"]);
  await expect(box).toHaveValue("先生");

  await page.getByRole("link", { name: "こころ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "こころ" })).toBeVisible();
  await page.goBack();
  await expect(titles).toHaveText(["こころ"]);
  await expect(box).toHaveValue("先生");

  await box.fill("無い言葉");
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page.getByText("該当する本がありません")).toBeVisible();
  await page.goBack();
  await expect(box).toHaveValue("先生");
  await expect(titles).toHaveText(["こころ"]);

  await box.fill("");
  await box.press("Enter");
  await expect(page).toHaveURL("/");
  await expect(titles).toHaveText(["坊っちゃん", "こころ"]);
});
