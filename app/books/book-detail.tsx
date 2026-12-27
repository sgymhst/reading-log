"use client";

// 詳細(S-2)。API から1冊を読み込んで、全項目を表示する
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatRating, STATUS_LABELS } from "../../lib/book-labels";
import type { toBookResponse } from "../../lib/book-response";

type Book = ReturnType<typeof toBookResponse>;
type State = { status: "loading" } | { status: "error" } | { status: "notFound" } | { status: "ok"; book: Book };

async function fetchBook(id: string): Promise<State> {
  const response = await fetch(`/api/books/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (response.status === 404) return { status: "notFound" };
  if (!response.ok) throw new Error(`status ${response.status}`);
  const book = await response.json();
  if (typeof book?.id !== "number" || typeof book.title !== "string") throw new Error("unexpected body");
  return { status: "ok", book };
}

const EMPTY = "未入力";

export function BookDetail({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // 画面を離れた後や、読み直した後に届いた古い返事は使わない
    let stale = false;
    fetchBook(id).then(
      (next) => !stale && setState(next),
      () => !stale && setState({ status: "error" }),
    );
    return () => {
      stale = true;
    };
  }, [id, attempt]);

  return (
    <>
      <p>
        <Link href="/">一覧へ戻る</Link>
      </p>
      {state.status === "loading" && <p>読み込み中です</p>}
      {state.status === "notFound" && <p>記録が見つかりません</p>}
      {state.status === "error" && (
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
      )}
      {state.status === "ok" && <BookFields book={state.book} />}
    </>
  );
}

function BookFields({ book }: { book: Book }) {
  const status = STATUS_LABELS[book.status];
  return (
    <>
      <h1>{book.title}</h1>
      <dl>
        <dt>著者</dt>
        <dd>{book.author ?? EMPTY}</dd>
        <dt>ジャンル</dt>
        <dd>{book.genre ?? EMPTY}</dd>
        <dt>出版社</dt>
        <dd>{book.publisher ?? EMPTY}</dd>
        <dt>状態</dt>
        <dd>{book.finished_on ? `${status}（${book.finished_on}）` : status}</dd>
        <dt>評価</dt>
        <dd>{formatRating(book.rating)}</dd>
        <dt>感想メモ</dt>
        <dd className="memo">{book.memo ?? EMPTY}</dd>
      </dl>
    </>
  );
}
