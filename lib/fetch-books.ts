// 一覧の API の読み込み。一覧と水槽が同じ URL を同時に読むときは、1回の読み込みを分け合う。
// 分け合うのは返事を待っている間だけで、結果は残さない
import type { toBookResponse } from "./book-response";
import { requestTimeout } from "./request-timeout";

type Book = ReturnType<typeof toBookResponse>;

const pending = new Map<string, Promise<Book[]>>();

// 返事が無い、200 でない、想定した形でない場合は、どれも失敗にする(API 設計書 5章)
async function request(url: string): Promise<Book[]> {
  const response = await fetch(url, { cache: "no-store", signal: requestTimeout() });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.books)) throw new Error("unexpected body");
  return body.books;
}

export function fetchBooks(url = "/api/books"): Promise<Book[]> {
  const found = pending.get(url);
  if (found) return found;
  const created: Promise<Book[]> = request(url).finally(() => {
    if (pending.get(url) === created) pending.delete(url);
  });
  pending.set(url, created);
  return created;
}

// 記録を変えた後は、変える前に始めた読み込みを使い回さない
export function forgetPendingBooks() {
  pending.clear();
}
