"use client";

// 本の入力フォーム(S-3)。登録と編集で共通。入力の確認は API と同じもので行う
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { parseBookInput } from "../../lib/book-input";
import { STATUS_LABELS } from "../../lib/book-labels";
import { GENRES, STATUSES } from "../../lib/book-options";
import { forgetPendingBooks } from "../../lib/fetch-books";
import { requestTimeout } from "../../lib/request-timeout";
import type { Book } from "./use-book";

const EMPTY = {
  title: "",
  author: "",
  genre: "",
  publisher: "",
  status: "want",
  finished_on: "",
  rating: "",
  memo: "",
};
type Values = typeof EMPTY;
type Errors = Partial<Record<keyof Values, string>>;

const SAVE_FAILED = "保存できませんでした。もう一度お試しください。";
const DATE_INVALID = "読了日は正しい日付を入力してください";

// 保存してある内容を、入力欄の値にする
const toValues = (book: Book): Values => ({
  title: book.title,
  author: book.author ?? "",
  genre: book.genre ?? "",
  publisher: book.publisher ?? "",
  status: book.status,
  finished_on: book.finished_on ?? "",
  rating: book.rating === null ? "" : String(book.rating),
  memo: book.memo ?? "",
});

// 送る形にする。空欄を null にするなどの整え方は parseBookInput とサーバーに任せる
const toBody = (values: Values) => ({
  ...values,
  finished_on: values.status === "done" ? values.finished_on : null,
  rating: values.rating === "" ? null : Number(values.rating),
});

// 保存できたら番号を返す。できなければ、画面に出す内容を返す。id があれば編集
async function save(
  body: unknown,
  id: number | undefined,
): Promise<{ id?: number; errors?: Errors; banner?: string }> {
  const editing = id !== undefined;
  try {
    const response = await fetch(editing ? `/api/books/${id}` : "/api/books", {
      method: editing ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: requestTimeout(),
    });
    const result = await response.json();
    if (response.status === (editing ? 200 : 201) && typeof result?.id === "number") return { id: result.id };
    if (response.status === 400 && result?.errors) return { errors: result.errors };
    const explains = response.status === 400 || (editing && response.status === 404);
    if (explains && typeof result?.message === "string") return { banner: result.message };
  } catch {
    // 返事が無い、JSON でない場合は、下の文言を出す
  } finally {
    // 返事が無くても保存されていることがあるので、結果によらず読み直させる
    forgetPendingBooks();
  }
  return { banner: SAVE_FAILED };
}

// この TypeScript の型定義に無いので、使う分だけ書く
type NavigationHistory = { currentEntry: { index: number } | null; entries(): { url: string | null }[] };

// 1つ前の履歴が、この本の詳細かどうか。Navigation API の無いブラウザでは false
function cameFromDetail(id: number) {
  const { navigation } = window as { navigation?: NavigationHistory };
  const index = navigation?.currentEntry?.index ?? 0;
  const previous = navigation && index > 0 ? navigation.entries()[index - 1].url : null;
  return previous !== null && new URL(previous).pathname === `/books/${id}`;
}

export function BookForm({ book }: { book?: Book }) {
  const router = useRouter();
  const [initial] = useState<Values>(() => (book ? toValues(book) : EMPTY));
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // 編集を終えて詳細に移る。詳細から来たなら1つ戻る(置き換えると、同じ詳細が履歴に2つ並ぶ)。
  // それ以外(URL を直接開いた等)は、戻るとアプリの外に出ることがあるので置き換える
  function showDetail(id: number) {
    if (cameFromDetail(id)) router.back();
    else router.replace(`/books/${id}`);
  }

  const set = (name: keyof Values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));

  // 中途半端な日付や実在しない日付は、値が空になる。そのまま送らないように調べる
  const hasBadDate = () => values.status === "done" && Boolean(dateRef.current?.validity.badInput);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBanner("");

    const body = toBody(values);
    const parsed = parseBookInput(body);
    const found: Errors = { ...(parsed.ok ? {} : parsed.errors) };
    if (hasBadDate()) found.finished_on = DATE_INVALID;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    const result = await save(body, book?.id);
    if (result.id !== undefined) {
      // 移るまでボタンは押せないままにする(二重登録を防ぐ)。
      // 戻るボタンで入力の画面に戻らないように、登録の画面は履歴に残さない
      if (book) showDetail(result.id);
      else router.replace(`/books/${result.id}`);
      return;
    }
    setErrors(result.errors ?? {});
    setBanner(result.banner ?? "");
    setSaving(false);
  }

  // 取り消しの戻り先は、登録では一覧、編集では詳細
  function leave() {
    if (book) showDetail(book.id);
    else router.push("/");
  }

  function cancel() {
    const changed = JSON.stringify(values) !== JSON.stringify(initial) || hasBadDate();
    if (changed) dialogRef.current?.showModal();
    else leave();
  }

  // 入力欄と、その誤りの理由を結び付ける
  const attrs = (name: keyof Values) => ({
    id: name,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });
  const error = (name: keyof Values) =>
    errors[name] && (
      <p className="error" id={`${name}-error`}>
        {errors[name]}
      </p>
    );
  const field = (name: keyof Values, label: string, control: ReactNode) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {control}
      {error(name)}
    </div>
  );

  return (
    <>
      {banner && (
        <p className="banner" role="alert">
          {banner}
        </p>
      )}
      <form onSubmit={submit} noValidate>
        {field("title", "タイトル（必須）", <input type="text" {...attrs("title")} value={values.title} onChange={set("title")} />)}
        {field("author", "著者", <input type="text" {...attrs("author")} value={values.author} onChange={set("author")} />)}
        {field(
          "genre",
          "ジャンル",
          <select {...attrs("genre")} value={values.genre} onChange={set("genre")}>
            <option value="">選択しない</option>
            {GENRES.map((genre) => (
              <option key={genre}>{genre}</option>
            ))}
          </select>,
        )}
        {field("publisher", "出版社", <input type="text" {...attrs("publisher")} value={values.publisher} onChange={set("publisher")} />)}
        <fieldset className="field">
          <legend>読書状態</legend>
          <div>
            {STATUSES.map((status) => (
              <label key={status}>
                <input type="radio" name="status" value={status} checked={values.status === status} onChange={set("status")} />
                {STATUS_LABELS[status]}
              </label>
            ))}
          </div>
          {error("status")}
        </fieldset>
        {field(
          "finished_on",
          "読了日",
          <input
            type="date"
            ref={dateRef}
            {...attrs("finished_on")}
            value={values.finished_on}
            onChange={set("finished_on")}
            disabled={values.status !== "done"}
          />,
        )}
        {field(
          "rating",
          "評価",
          <select {...attrs("rating")} value={values.rating} onChange={set("rating")}>
            <option value="">未評価</option>
            {[1, 2, 3, 4, 5].map((rating) => (
              <option key={rating} value={rating}>
                ★{rating}
              </option>
            ))}
          </select>,
        )}
        <div className="field">
          <label htmlFor="memo">感想メモ</label>
          {/* maxLength は絵文字を2文字に数えるので使わない(API 設計書 4章) */}
          <textarea rows={6} {...attrs("memo")} value={values.memo} onChange={set("memo")} />
          <span className="count">{[...values.memo].length} / 2000</span>
          {error("memo")}
        </div>
        <div className="actions">
          <button type="button" className="button" onClick={cancel} disabled={saving}>
            取り消し
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            保存
          </button>
        </div>
      </form>
      <dialog ref={dialogRef} aria-labelledby="discard-title">
        <p id="discard-title">入力した内容を破棄しますか？</p>
        <div className="actions">
          <button type="button" className="button" onClick={() => dialogRef.current?.close()}>
            入力を続ける
          </button>
          <button type="button" className="button" onClick={leave}>
            破棄する
          </button>
        </div>
      </dialog>
    </>
  );
}
