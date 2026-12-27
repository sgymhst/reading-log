// @vitest-environment jsdom
// 一覧(S-1)の表示を固定する(画面設計書 4章・5章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookList } from "./book-list";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

const reply = (body: unknown, status = 200) => Response.json(body, { status });
const book = (values: Record<string, unknown>) => ({
  id: 1,
  title: "こころ",
  author: "夏目漱石",
  status: "done",
  rating: 4,
  ...values,
});
const cells = () => screen.getAllByRole("row").slice(1).map((row) => [...row.querySelectorAll("td")].map((td) => td.textContent));

describe("一覧", () => {
  it("タイトル、著者、状態、評価を、返された順に表示する", async () => {
    fetchMock.mockResolvedValue(
      reply({
        books: [book({ id: 2 }), book({ id: 1, title: "坊っちゃん", author: null, status: "reading", rating: null })],
      }),
    );
    render(<BookList />);
    await screen.findByRole("table");
    expect(cells()).toEqual([
      ["こころ", "夏目漱石", "読了", "★★★★☆"],
      ["坊っちゃん", "", "読書中", "未評価"],
    ]);
  });

  it("タイトルは、その本の詳細へのリンクになる", async () => {
    fetchMock.mockResolvedValue(reply({ books: [book({ id: 7 })] }));
    render(<BookList />);
    expect(await screen.findByRole("link", { name: "こころ" })).toHaveAttribute("href", "/books/7");
  });

  it("HTML のタグは、文字としてそのまま表示する", async () => {
    fetchMock.mockResolvedValue(reply({ books: [book({ title: "<b>太字</b>" })] }));
    render(<BookList />);
    expect(await screen.findByText("<b>太字</b>")).toBeInTheDocument();
  });

  it("0件のときは、まだ記録がないことを表示する", async () => {
    fetchMock.mockResolvedValue(reply({ books: [] }));
    render(<BookList />);
    expect(await screen.findByText("まだ記録がありません")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it.each([
    ["500 が返る", () => Promise.resolve(reply({ message: "内部の内容" }, 500))],
    ["返事が無い", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["JSON でない", () => Promise.resolve(new Response("<html>"))],
    ["想定した形でない", () => Promise.resolve(reply({}))],
  ])("%s ときは、読み込めなかったことを表示し、0件とは区別する", async (_label, result) => {
    fetchMock.mockImplementation(result);
    render(<BookList />);
    expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
    expect(screen.queryByText("まだ記録がありません")).not.toBeInTheDocument();
    expect(screen.queryByText("内部の内容")).not.toBeInTheDocument();
  });

  it("「再読み込み」で読み直す", async () => {
    fetchMock.mockResolvedValueOnce(reply({}, 500)).mockResolvedValueOnce(reply({ books: [book({})] }));
    render(<BookList />);
    fireEvent.click(await screen.findByRole("button", { name: "再読み込み" }));
    expect(await screen.findByText("こころ")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
