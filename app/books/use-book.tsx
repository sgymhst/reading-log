"use client";

// 1冊の読み込みと、その間の表示。詳細(S-2)と編集(S-3)で共通
import { useEffect, useState } from "react";
import type { toBookResponse } from "../../lib/book-response";
import { requestTimeout } from "../../lib/request-timeout";

export type Book = ReturnType<typeof toBookResponse>;
export type BookState = { status: "loading" } | { status: "error" } | { status: "notFound" } | { status: "ok"; book: Book };

async function fetchBook(id: string): Promise<BookState> {
  const response = await fetch(`/api/books/${encodeURIComponent(id)}`, { cache: "no-store", signal: requestTimeout() });
  if (response.status === 404) return { status: "notFound" };
  if (!response.ok) throw new Error(`status ${response.status}`);
  const book = await response.json();
  if (typeof book?.id !== "number" || typeof book.title !== "string") throw new Error("unexpected body");
  return { status: "ok", book };
}

export function useBook(id: string) {
  const [state, setState] = useState<BookState>({ status: "loading" });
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

  const reload = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };
  return { state, setState, reload };
}

export function BookLoadStatus({ state, reload }: { state: BookState; reload: () => void }) {
  if (state.status === "loading") return <p>読み込み中です</p>;
  if (state.status === "notFound") return <p>記録が見つかりません</p>;
  if (state.status === "ok") return null;
  return (
    <div className="banner" role="alert">
      <p>読み込めませんでした。</p>
      <button type="button" onClick={reload}>
        再読み込み
      </button>
    </div>
  );
}
