// @vitest-environment jsdom
// 一覧を開いたときの読み込みが1回であることと、記録を変えた後は読み直すことを固定する
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchBooks, forgetPendingBooks } from "../lib/fetch-books";
import { BookList } from "./book-list";
import { BookDetail } from "./books/book-detail";
import { BookForm } from "./books/book-form";
import { Tank } from "./tank";

let query = "";
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => new URLSearchParams(query),
}));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  forgetPendingBooks();
  fetchMock.mockReset();
  replace.mockReset();
  query = "";
});

const book = { id: 7, title: "こころ", author: null, genre: null, publisher: null, status: "done", finished_on: null, rating: null, memo: null };
const listRequests = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/books" && !init?.method);

// 変える前に始めた一覧の読み込みが、返事の来ないまま残っている状態にする
function keepListPending(reply: () => Response) {
  fetchMock.mockImplementation((url, init) =>
    url === "/api/books" && !init?.method ? new Promise(() => {}) : Promise.resolve(reply()),
  );
  fetchBooks();
}

describe("一覧を開いたとき", () => {
  it("水槽と一覧で、読み込みは1回", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ books: [book] })));
    render(
      <>
        <Tank />
        <BookList />
      </>,
    );
    await screen.findByRole("table");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("記録を変えた後は、前からの読み込みを使い回さない", () => {
  it("登録", async () => {
    keepListPending(() => Response.json({ id: 7 }, { status: 201 }));
    render(<BookForm />);
    fireEvent.change(screen.getByLabelText("タイトル（必須）"), { target: { value: "こころ" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    fetchBooks();
    expect(listRequests()).toHaveLength(2);
  });

  it("削除", async () => {
    keepListPending(() => new Response(null, { status: 204 }));
    fetchMock.mockImplementationOnce(() => Promise.resolve(Response.json(book)));
    render(<BookDetail id="7" />);
    fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    fireEvent.click(screen.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    fetchBooks();
    expect(listRequests()).toHaveLength(2);
  });
});
