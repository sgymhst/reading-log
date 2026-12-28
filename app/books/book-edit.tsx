"use client";

// 編集(S-3)。今の内容を読み込んでから、登録と同じフォームに入れる
import Link from "next/link";
import { BookForm } from "./book-form";
import { BookLoadStatus, useBook } from "./use-book";

export function BookEdit({ id }: { id: string }) {
  const { state, reload } = useBook(id);

  return (
    <>
      <h1>本を編集</h1>
      {state.status === "ok" ? (
        <BookForm book={state.book} />
      ) : (
        <>
          <p>
            <Link href="/">一覧へ戻る</Link>
          </p>
          <BookLoadStatus state={state} reload={reload} />
        </>
      )}
    </>
  );
}
