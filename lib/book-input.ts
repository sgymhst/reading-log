// 登録と編集で送られる8項目の、整え方と確認(API 設計書 4章・5章)
import { z } from "zod";
import { GENRES, STATUSES } from "./book-options";

const FIELDS = ["title", "author", "genre", "publisher", "status", "finished_on", "rating", "memo"] as const;

const DATE_INVALID = "読了日は正しい日付を入力してください";
const DATE_FUTURE = "読了日は今日以前の日付を入力してください";

// 年の打ち間違い(0006 年など)を保存しないための下限
const DATE_MIN = "1900-01-01";
const DATE_TOO_OLD = `読了日は${DATE_MIN}以降の日付を入力してください`;

// 文字数は符号位置で数える。value.length や Zod の max は、絵文字を2文字に数える
const withinLength = (max: number) => (value: string) => [...value].length <= max;

// PostgreSQL は NUL 文字を保存できないので、DB に送る前に拒む
const withoutNul = (value: string) => !value.includes("\u0000");

const trim = (value: unknown) => (typeof value === "string" ? value.trim() : value);
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

// 改行を \n に揃える。空白だけなら null、それ以外は書いたとおりに残す
const normalizeMemo = (value: unknown) =>
  blankToNull(typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value);

const optionalText = (label: string, max: number, normalize: (value: unknown) => unknown) =>
  z.preprocess(
    normalize,
    z
      .string({ error: `${label}の形式が正しくありません` })
      .refine(withoutNul, `${label}の形式が正しくありません`)
      .refine(withinLength(max), `${label}は${max}文字以内で入力してください`)
      .nullable(),
  );

// YYYY-MM-DD の形で、実在する日付か。2026-02-30 のような日付は、変換すると別の日になる
function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// 日本時間の今日(YYYY-MM-DD)。日本は夏時間が無いので、常に9時間を足す
const todayInJapan = (now: Date) => new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

const bookSchema = (today: string) =>
  z.object({
    title: z.preprocess(
      trim,
      z
        .string({
          error: (issue) =>
            issue.input === null ? "タイトルを入力してください" : "タイトルの形式が正しくありません",
        })
        .min(1, "タイトルを入力してください")
        .refine(withoutNul, "タイトルの形式が正しくありません")
        .refine(withinLength(255), "タイトルは255文字以内で入力してください"),
    ),
    author: optionalText("著者", 255, (value) => blankToNull(trim(value))),
    genre: z.preprocess(blankToNull, z.enum(GENRES, { error: "ジャンルは一覧から選んでください" }).nullable()),
    publisher: optionalText("出版社", 255, (value) => blankToNull(trim(value))),
    status: z.enum(STATUSES, { error: "読書状態を選んでください" }),
    finished_on: z.preprocess(
      blankToNull,
      z
        .string({ error: DATE_INVALID })
        .refine(isRealDate, { error: DATE_INVALID, abort: true })
        .refine((value) => value >= DATE_MIN, DATE_TOO_OLD)
        .refine((value) => value <= today, DATE_FUTURE)
        .nullable(),
    ),
    rating: z.preprocess(
      blankToNull,
      z
        .number({ error: "評価は1〜5から選んでください" })
        .refine((value) => Number.isInteger(value) && value >= 1 && value <= 5, "評価は1〜5から選んでください")
        .nullable(),
    ),
    memo: optionalText("感想メモ", 2000, normalizeMemo),
  });

export type BookInput = z.infer<ReturnType<typeof bookSchema>>;

export type ParseResult =
  | { ok: true; value: BookInput }
  | { ok: false; message: string; errors?: Record<string, string> };

export function parseBookInput(body: unknown, now = new Date()): ParseResult {
  const isObject = typeof body === "object" && body !== null && !Array.isArray(body);
  if (!isObject || !FIELDS.every((field) => Object.hasOwn(body, field))) {
    return { ok: false, message: "送られたデータを読み取れません" };
  }

  const raw = body as Record<string, unknown>;
  // 「読了」でなければ、送られた読了日は見ずに null にする
  const target = raw.status === "done" ? raw : { ...raw, finished_on: null };
  const result = bookSchema(todayInJapan(now)).safeParse(target);
  if (result.success) return { ok: true, value: result.data };

  // 誤りはまとめて返す。1項目につき、最初の1つだけ
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    errors[String(issue.path[0])] ??= issue.message;
  }
  return { ok: false, message: "入力内容を確認してください", errors };
}
