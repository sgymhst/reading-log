// 一覧の読み込みの分け合いを固定する
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchBooks, forgetPendingBooks } from "./fetch-books";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => {
  forgetPendingBooks();
  fetchMock.mockReset();
});

const reply = () => Promise.resolve(Response.json({ books: [] }));
const never = () => new Promise<Response>(() => {});

describe("一覧の読み込み", () => {
  it("返事を待っている間の同じ URL は、1回だけ読み込む", async () => {
    fetchMock.mockImplementation(reply);
    await Promise.all([fetchBooks(), fetchBooks()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("URL が違えば、別に読み込む", () => {
    fetchMock.mockImplementation(never);
    fetchBooks();
    fetchBooks("/api/books?q=x");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("返事が来た後は、結果を使い回さずに読み直す", async () => {
    fetchMock.mockImplementation(reply);
    await fetchBooks();
    await fetchBooks();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("失敗した後も、読み直す", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError()).mockImplementationOnce(reply);
    await expect(fetchBooks()).rejects.toThrow();
    await expect(fetchBooks()).resolves.toEqual([]);
  });
});
