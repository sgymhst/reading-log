// 入力の整え方と確認を固定する(API 設計書 4章・5章)
// 文言と値は設計書のとおりに書く
import { describe, expect, it } from "vitest";
import { parseBookInput } from "./book-input";

const base = {
  title: "こころ",
  author: null,
  genre: null,
  publisher: null,
  status: "want",
  finished_on: null,
  rating: null,
  memo: null,
};
// 日本時間の 2026-12-27 12:00
const now = new Date("2026-12-27T03:00:00Z");
const parse = (values: Record<string, unknown>) => parseBookInput({ ...base, ...values }, now);

describe("保存する形に整える", () => {
  it("正しい入力は、そのまま通る", () => {
    const input = {
      title: "こころ",
      author: "夏目漱石",
      genre: "小説",
      publisher: "岩波書店",
      status: "done",
      finished_on: "2026-12-20",
      rating: 4,
      memo: "先生の手紙",
    };
    expect(parse(input)).toEqual({ ok: true, value: input });
  });

  it.each(["title", "author", "publisher"])("%s は前後の空白(全角も)を取り除く", (field) => {
    expect(parse({ [field]: "　 こころ \n" })).toMatchObject({ value: { [field]: "こころ" } });
  });

  it.each(["author", "genre", "publisher", "finished_on", "rating", "memo"])(
    "%s は、空や空白だけなら null",
    (field) => {
      for (const blank of ["", "　 "]) {
        expect(parse({ status: "done", [field]: blank })).toMatchObject({ ok: true, value: { [field]: null } });
      }
    },
  );

  it("感想メモは改行を \\n に揃え、それ以外は書いたとおりに残す", () => {
    expect(parse({ memo: "  1行目\r\n2行目\r3行目  " })).toMatchObject({ value: { memo: "  1行目\n2行目\n3行目  " } });
  });

  it.each(["2026-12-20", "2999-01-01", "でたらめ", 123])("読了でなければ、読了日(%s)は見ずに null", (value) => {
    expect(parse({ status: "reading", finished_on: value })).toMatchObject({ ok: true, value: { finished_on: null } });
  });

  it("表に無い項目は捨てる", () => {
    const result = parse({ owner_id: "other", id: 99 });
    expect(result).toEqual({ ok: true, value: base });
  });
});

describe("文字数の上限", () => {
  it.each([
    ["title", 255],
    ["author", 255],
    ["publisher", 255],
    ["memo", 2000],
  ])("%s は絵文字を1文字と数えて %i 文字まで", (field, max) => {
    expect(parse({ [field]: "📚".repeat(max) })).toMatchObject({ ok: true });
    expect(parse({ [field]: "📚".repeat(max + 1) })).toMatchObject({ ok: false });
  });

  it("感想メモの CR+LF は1文字と数える", () => {
    expect(parse({ memo: `${"あ".repeat(1998)}\r\nあ` })).toMatchObject({ ok: true });
  });
});

describe("読了日(日本時間で判定する)", () => {
  // UTC の 15:00 が、日本時間の翌日 0:00
  it.each([
    ["2026-12-27T14:59:59Z", "2026-12-27", "2026-12-28"],
    ["2026-12-27T15:00:00Z", "2026-12-28", "2026-12-29"],
  ])("%s の時点では %s まで入力できる", (at, today, tomorrow) => {
    const input = (finished_on: string) => ({ ...base, status: "done", finished_on });
    expect(parseBookInput(input(today), new Date(at))).toMatchObject({ ok: true });
    expect(parseBookInput(input(tomorrow), new Date(at))).toMatchObject({
      errors: { finished_on: "読了日は今日以前の日付を入力してください" },
    });
  });

  it.each(["2026-02-30", "2026-13-01", "2026/12/20", "2026-12-20T00:00:00", "0000-01-01", 20261220])(
    "%s は日付として扱わない",
    (value) => {
      expect(parse({ status: "done", finished_on: value })).toMatchObject({
        errors: { finished_on: "読了日は正しい日付を入力してください" },
      });
    },
  );
});

describe("読了日の下限", () => {
  it("1900-01-01 は通る", () => {
    expect(parse({ status: "done", finished_on: "1900-01-01" })).toMatchObject({ ok: true });
  });

  it.each(["1899-12-31", "0006-01-02"])("%s は誤り", (finished_on) => {
    expect(parse({ status: "done", finished_on })).toMatchObject({
      errors: { finished_on: "読了日は1900-01-01以降の日付を入力してください" },
    });
  });

  it("読了でなければ、古い日付が送られても null にして通す", () => {
    expect(parse({ status: "want", finished_on: "0006-01-02" })).toMatchObject({ value: { finished_on: null } });
  });
});

describe("誤りの文言", () => {
  it.each([
    ["title", "　", "タイトルを入力してください"],
    ["title", null, "タイトルを入力してください"],
    ["title", "あ".repeat(256), "タイトルは255文字以内で入力してください"],
    ["title", 1, "タイトルの形式が正しくありません"],
    ["title", "a\u0000b", "タイトルの形式が正しくありません"],
    ["author", "あ".repeat(256), "著者は255文字以内で入力してください"],
    ["author", 1, "著者の形式が正しくありません"],
    ["publisher", "あ".repeat(256), "出版社は255文字以内で入力してください"],
    ["publisher", [], "出版社の形式が正しくありません"],
    ["memo", "あ".repeat(2001), "感想メモは2000文字以内で入力してください"],
    ["memo", true, "感想メモの形式が正しくありません"],
    ["memo", "a\u0000b", "感想メモの形式が正しくありません"],
    ["genre", "詩", "ジャンルは一覧から選んでください"],
    ["genre", 1, "ジャンルは一覧から選んでください"],
    ["status", null, "読書状態を選んでください"],
    ["status", "finished", "読書状態を選んでください"],
    ["rating", 0, "評価は1〜5から選んでください"],
    ["rating", 6, "評価は1〜5から選んでください"],
    ["rating", 1.5, "評価は1〜5から選んでください"],
    ["rating", "3", "評価は1〜5から選んでください"],
  ])("%s が %o のとき", (field, value, message) => {
    expect(parse({ [field]: value })).toEqual({
      ok: false,
      message: "入力内容を確認してください",
      errors: { [field]: message },
    });
  });

  it("複数の誤りは、まとめて返す", () => {
    expect(parse({ title: "", rating: 9 })).toMatchObject({
      errors: { title: "タイトルを入力してください", rating: "評価は1〜5から選んでください" },
    });
  });
});

describe("読み取れないデータ", () => {
  const withoutMemo = Object.fromEntries(Object.entries(base).filter(([key]) => key !== "memo"));

  it.each([
    ["null", null],
    ["配列", []],
    ["文字列", "こころ"],
    ["8項目が揃っていない", withoutMemo],
  ])("%s", (_label, body) => {
    expect(parseBookInput(body, now)).toEqual({ ok: false, message: "送られたデータを読み取れません" });
  });
});
