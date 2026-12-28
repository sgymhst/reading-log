"use client";

// 一覧(S-1)の検索欄と表。検索語は URL の q に持ち、API から自分の記録を読み込んで表示する
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { formatRating, STATUS_LABELS } from "../lib/book-labels";
import type { toBookResponse } from "../lib/book-response";
import { requestTimeout } from "../lib/request-timeout";

type Book = ReturnType<typeof toBookResponse>;
type State = { status: "loading" } | { status: "error" } | { status: "ok"; books: Book[] };

// 返事が無い、200 でない、想定した形でない場合は、どれも失敗にする(API 設計書 5章)
async function fetchBooks(keyword: string): Promise<Book[]> {
  const url = keyword ? `/api/books?q=${encodeURIComponent(keyword)}` : "/api/books";
  const response = await fetch(url, { cache: "no-store", signal: requestTimeout() });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.books)) throw new Error("unexpected body");
  return body.books;
}

export function BookList() {
  const router = useRouter();
  const keyword = (useSearchParams().get("q") ?? "").trim();

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = String(new FormData(event.currentTarget).get("q")).trim();
    if (next !== keyword) router.push(next ? `/?q=${encodeURIComponent(next)}` : "/");
  }

  return (
    <>
      {/* key: 戻るボタンなどで URL が変わったら、欄の中身も合わせる */}
      <form role="search" className="search" onSubmit={search} key={`form:${keyword}`}>
        <label htmlFor="q">検索</label>
        {/* 検索語は URL に入るので、長すぎるとサーバーの上限を超えて、画面ごとエラーになる */}
        <input id="q" name="q" type="search" maxLength={100} defaultValue={keyword} />
        <button type="submit" className="button">
          検索
        </button>
      </form>
      {/* key: 検索語が変わったら、読み込み中からやり直す */}
      <Results key={`results:${keyword}`} keyword={keyword} />
    </>
  );
}

function Results({ keyword }: { keyword: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // 画面を離れた後や、読み直した後に届いた古い返事は使わない
    let stale = false;
    fetchBooks(keyword).then(
      (books) => !stale && setState({ status: "ok", books }),
      () => !stale && setState({ status: "error" }),
    );
    return () => {
      stale = true;
    };
  }, [keyword, attempt]);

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

  if (state.books.length === 0) return <p>{keyword ? "該当する本がありません" : "まだ記録がありません"}</p>;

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
