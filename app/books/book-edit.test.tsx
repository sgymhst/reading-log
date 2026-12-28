// @vitest-environment jsdom
// 編集画面(S-3)の読み込みを固定する(画面設計書 4章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookEdit } from "./book-edit";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

const reply = (body: unknown, status = 200) => Response.json(body, { status });
const book = { id: 7, title: "こころ", status: "want", author: null, genre: null, publisher: null, finished_on: null, rating: null, memo: null };

describe("編集の読み込み", () => {
  it("読み込むまでは入力欄を出さず、読み込んだら今の内容を入れる", async () => {
    fetchMock.mockResolvedValue(reply(book));
    render(<BookEdit id="7" />);
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
    expect(await screen.findByLabelText("タイトル（必須）")).toHaveValue("こころ");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/books/7");
  });

  it("404 は、見つからないことと一覧へのリンクを表示し、入力欄を出さない", async () => {
    fetchMock.mockResolvedValue(reply({}, 404));
    render(<BookEdit id="7" />);
    expect(await screen.findByText("記録が見つかりません")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "一覧へ戻る" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
  });

  it("読み込みの失敗は、「再読み込み」で読み直せる", async () => {
    fetchMock.mockResolvedValueOnce(reply({}, 500)).mockResolvedValueOnce(reply(book));
    render(<BookEdit id="7" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
    fireEvent.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(await screen.findByLabelText("タイトル（必須）")).toHaveValue("こころ");
  });
});
