"use client";

// 詳細(S-2)と削除の確認(S-4)。API から1冊を読み込んで、全項目を表示する
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { formatRating, STATUS_LABELS } from "../../lib/book-labels";
import { forgetPendingBooks } from "../../lib/fetch-books";
import { requestTimeout } from "../../lib/request-timeout";
import { type Book, BookLoadStatus, useBook } from "./use-book";

const DELETE_FAILED = "削除できませんでした。もう一度お試しください。";

async function deleteBook(id: number): Promise<"deleted" | "notFound" | "failed"> {
  try {
    const response = await fetch(`/api/books/${id}`, { method: "DELETE", signal: requestTimeout() });
    if (response.status === 204) return "deleted";
    if (response.status === 404) return "notFound";
  } catch {
    // 返事が無い場合も、失敗として知らせる
  } finally {
    // 返事が無くても削除されていることがあるので、結果によらず読み直させる
    forgetPendingBooks();
  }
  return "failed";
}

const EMPTY = "未入力";

export function BookDetail({ id }: { id: string }) {
  const { state, setState, reload } = useBook(id);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openConfirm() {
    setDeleteFailed(false);
    dialogRef.current?.showModal();
  }

  async function remove(bookId: number) {
    setDeleting(true);
    const result = await deleteBook(bookId);
    if (result === "deleted") {
      // 移るまでボタンは押せないままにする。消した本の画面は履歴に残さない
      router.replace("/");
      return;
    }
    // ダイアログを開いたままだと、上部の知らせが後ろに隠れる
    dialogRef.current?.close();
    setDeleting(false);
    if (result === "notFound") setState({ status: "notFound" });
    else setDeleteFailed(true);
  }

  return (
    <>
      {deleteFailed && (
        <p className="banner" role="alert">
          {DELETE_FAILED}
        </p>
      )}
      <div className="bar">
        <Link href="/">一覧へ戻る</Link>
        {state.status === "ok" && (
          <span>
            <Link href={`/books/${state.book.id}/edit`} className="button">
              編集
            </Link>{" "}
            <button type="button" className="button danger" onClick={openConfirm}>
              削除
            </button>
          </span>
        )}
      </div>
      <BookLoadStatus state={state} reload={reload} />
      {state.status === "ok" && (
        <>
          <BookFields book={state.book} />
          {/* 送信中は Esc でも閉じない */}
          <dialog ref={dialogRef} aria-labelledby="delete-title" onCancel={(event) => deleting && event.preventDefault()}>
            <p id="delete-title">
              『{state.book.title}』を削除しますか？
              <br />
              元に戻せません。
            </p>
            <div className="actions">
              <button type="button" className="button" onClick={() => dialogRef.current?.close()} disabled={deleting}>
                キャンセル
              </button>
              <button type="button" className="button danger" onClick={() => remove(state.book.id)} disabled={deleting}>
                削除する
              </button>
            </div>
          </dialog>
        </>
      )}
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
