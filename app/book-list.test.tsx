// @vitest-environment jsdom
// 一覧(S-1)の表示を固定する(画面設計書 4章・5章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetPendingBooks } from "../lib/fetch-books";
import { BookList } from "./book-list";

const push = vi.fn();
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(query),
}));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => {
  cleanup();
  forgetPendingBooks();
  push.mockReset();
  query = "";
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

describe("検索", () => {
  const box = () => screen.getByRole("searchbox", { name: "検索" });
  const submit = (value: string) => {
    fireEvent.change(box(), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "検索" }));
  };

  it("URL の検索語で読み込み、欄にも入れる", async () => {
    query = "q=" + encodeURIComponent("漱石 %");
    fetchMock.mockResolvedValue(reply({ books: [book({})] }));
    render(<BookList />);
    await screen.findByRole("table");
    expect(box()).toHaveValue("漱石 %");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/books?q=" + encodeURIComponent("漱石 %"));
  });

  it("入力しただけでは探さず、押すと前後の空白を除いた語を URL に入れる", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<BookList />);
    fireEvent.change(box(), { target: { value: "こころ" } });
    expect(push).not.toHaveBeenCalled();
    submit("　a&b ");
    expect(push).toHaveBeenCalledWith("/?q=a%26b");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("欄を空にして検索すると、全件の URL に戻る", () => {
    query = "q=x";
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<BookList />);
    submit("  ");
    expect(push).toHaveBeenCalledWith("/");
  });

  it("該当が無いことは、記録が無いことと分けて表示する", async () => {
    query = "q=x";
    fetchMock.mockResolvedValue(reply({ books: [] }));
    render(<BookList />);
    expect(await screen.findByText("該当する本がありません")).toBeInTheDocument();
    expect(screen.queryByText("まだ記録がありません")).not.toBeInTheDocument();
  });

  it("「再読み込み」は、同じ検索語でやり直す", async () => {
    query = "q=x";
    fetchMock.mockResolvedValueOnce(reply({}, 500)).mockResolvedValueOnce(reply({ books: [book({})] }));
    render(<BookList />);
    fireEvent.click(await screen.findByRole("button", { name: "再読み込み" }));
    await screen.findByRole("table");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/books?q=x");
  });
});
