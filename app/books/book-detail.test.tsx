// @vitest-environment jsdom
// 詳細(S-2)の表示と削除(S-4)を固定する(画面設計書 1章・3章・4章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BookDetail } from "./book-detail";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

// jsdom は <dialog> の開閉を持たないので、open の付け外しだけを用意する
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

afterEach(() => {
  replace.mockReset();
  cleanup();
  fetchMock.mockReset();
});

const reply = (body: unknown, status = 200) => Response.json(body, { status });
const book = {
  id: 7,
  title: "こころ",
  author: "夏目漱石",
  genre: "小説",
  publisher: "岩波書店",
  status: "done",
  finished_on: "2026-12-20",
  rating: 4,
  memo: "1行目\n<b>2行目</b>",
};
const values = () => screen.getAllByRole("definition").map((dd) => dd.textContent);

describe("詳細", () => {
  it("全項目を表示する。感想の改行とタグは、書いたとおりの文字で残る", async () => {
    fetchMock.mockResolvedValue(reply(book));
    render(<BookDetail id="7" />);
    expect(await screen.findByRole("heading", { name: "こころ" })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/books/7");
    expect(screen.getByRole("link", { name: "編集" })).toHaveAttribute("href", "/books/7/edit");
    expect(values()).toEqual(["夏目漱石", "小説", "岩波書店", "読了（2026-12-20）", "★★★★☆", "1行目\n<b>2行目</b>"]);
  });

  it("未入力の項目は「未入力」、評価が無ければ「未評価」", async () => {
    fetchMock.mockResolvedValue(
      reply({ ...book, author: null, genre: null, publisher: null, finished_on: null, rating: null, memo: null }),
    );
    render(<BookDetail id="7" />);
    await screen.findByRole("heading");
    expect(values()).toEqual(["未入力", "未入力", "未入力", "読了", "未評価", "未入力"]);
  });

  it("404 は、見つからないことと一覧へのリンクを表示する", async () => {
    fetchMock.mockResolvedValue(reply({ message: "記録が見つかりません" }, 404));
    render(<BookDetail id="abc" />);
    expect(await screen.findByText("記録が見つかりません")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "一覧へ戻る" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "再読み込み" })).not.toBeInTheDocument();
  });

  it.each([
    ["500", () => Promise.resolve(reply({}, 500))],
    ["返事なし", () => Promise.reject(new TypeError())],
    ["形が違う", () => Promise.resolve(reply({}))],
  ])("%s は読み込みの失敗。「再読み込み」で読み直せる", async (_label, result) => {
    fetchMock.mockImplementationOnce(result).mockResolvedValueOnce(reply(book));
    render(<BookDetail id="7" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
    fireEvent.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(await screen.findByRole("heading", { name: "こころ" })).toBeInTheDocument();
  });
});

describe("削除", () => {
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  async function openConfirm(result: () => Promise<Response>) {
    fetchMock.mockResolvedValueOnce(reply(book)).mockImplementation(result);
    render(<BookDetail id="7" />);
    await screen.findByRole("heading");
    click("削除");
  }
  const gone = () => Promise.resolve(new Response(null, { status: 204 }));

  it("確認を出し、キャンセルすると何も送らない", async () => {
    await openConfirm(gone);
    expect(screen.getByRole("dialog")).toHaveTextContent("『こころ』を削除しますか？元に戻せません。");
    click("キャンセル");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("「削除する」で DELETE を送り、一覧に移る(履歴は置き換える)", async () => {
    await openConfirm(gone);
    click("削除する");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(fetchMock.mock.calls[1]).toEqual(["/api/books/7", { method: "DELETE", signal: expect.any(AbortSignal) }]);
  });

  it("送信中はどちらのボタンも押せず、2回送らない", async () => {
    await openConfirm(() => new Promise(() => {}));
    click("削除する");
    click("削除する");
    expect(screen.getByRole("button", { name: "削除する" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "キャンセル" })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("404 は、見つからないことを表示する", async () => {
    await openConfirm(() => Promise.resolve(reply({ message: "記録が見つかりません" }, 404)));
    click("削除する");
    expect(await screen.findByText("記録が見つかりません")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["500", () => Promise.resolve(reply({}, 500))],
    ["返事なし", () => Promise.reject(new TypeError())],
    ["204 でない成功", () => Promise.resolve(reply({}, 200))],
  ])("%s はダイアログを閉じて上部に知らせ、押し直せる", async (_label, result) => {
    await openConfirm(result);
    click("削除する");
    expect(await screen.findByRole("alert")).toHaveTextContent("削除できませんでした。もう一度お試しください。");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    click("削除");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "削除する" })).toBeEnabled();
  });
});
