// @vitest-environment jsdom
// 詳細(S-2)の表示を固定する(画面設計書 1章・4章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookDetail } from "./book-detail";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => {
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
