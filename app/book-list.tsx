"use client";

// 一覧(S-1)の表。API から自分の記録を読み込んで表示する
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatRating, STATUS_LABELS } from "../lib/book-labels";
import type { toBookResponse } from "../lib/book-response";

type Book = ReturnType<typeof toBookResponse>;
type State = { status: "loading" } | { status: "error" } | { status: "ok"; books: Book[] };

// 返事が無い、200 でない、想定した形でない場合は、どれも失敗にする(API 設計書 5章)
async function fetchBooks(): Promise<Book[]> {
  const response = await fetch("/api/books", { cache: "no-store" });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.books)) throw new Error("unexpected body");
  return body.books;
}

export function BookList() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // 画面を離れた後や、読み直した後に届いた古い返事は使わない
    let stale = false;
    fetchBooks().then(
      (books) => !stale && setState({ status: "ok", books }),
      () => !stale && setState({ status: "error" }),
    );
    return () => {
      stale = true;
    };
  }, [attempt]);

  if (state.status === "loading") return <p>読み込み中です</p>;

  if (state.status === "error") {
    return (
      <div className="banner" role="alert">
        <p>読み込めませんでした。</p>
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
        >
          再読み込み
        </button>
      </div>
    );
  }

  if (state.books.length === 0) return <p>まだ記録がありません</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>タイトル</th>
          <th>著者</th>
          <th>状態</th>
          <th>評価</th>
        </tr>
      </thead>
      <tbody>
        {state.books.map((book) => (
          <tr key={book.id}>
            <td>
              <Link href={`/books/${book.id}`}>{book.title}</Link>
            </td>
            <td>{book.author}</td>
            <td>{STATUS_LABELS[book.status]}</td>
            <td>{formatRating(book.rating)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
