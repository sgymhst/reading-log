// books テーブルの決まりを固定する(要件定義書 4-1・6-1、API 設計書 4章)
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { books } from "./schema";

const db = drizzle(process.env.DATABASE_URL!);
const base = { owner_id: "test-owner", title: "こころ", status: "want" as const };
type NewBook = typeof books.$inferInsert;

// 型では書けない不正な値も DB に送って確かめるため、ここだけ型を外す
const insert = (values: Record<string, unknown>) =>
  db.insert(books).values({ ...base, ...values } as NewBook).returning();

beforeEach(async () => {
  await db.delete(books);
});

afterAll(async () => {
  await db.$client.end();
});

describe("保存できる値", () => {
  it("保存した値が、そのまま読める", async () => {
    const values = {
      ...base,
      author: "夏目漱石",
      genre: "小説" as const,
      publisher: "岩波書店",
      status: "done" as const,
      finished_on: "2026-12-20",
      rating: 4,
      memo: "1行目\n2行目📚",
    };
    const [saved] = await db.insert(books).values(values).returning();
    const [read] = await db.select().from(books).where(eq(books.id, saved.id));
    expect(read).toMatchObject(values);
  });

  it.each([
    ["任意の項目がすべて未入力", {}],
    ["読了で読了日なし", { status: "done" }],
    ["評価 1", { rating: 1 }],
    ["評価 5", { rating: 5 }],
    ["タイトル 絵文字255文字", { title: "📚".repeat(255) }],
    ["著者と出版社 255文字", { author: "あ".repeat(255), publisher: "あ".repeat(255) }],
    ["感想 絵文字2000文字", { memo: "📚".repeat(2000) }],
  ])("%s は保存できる", async (_label, values) => {
    await expect(insert(values)).resolves.toHaveLength(1);
  });
});

// 値は schema.ts から読まず、要件定義書 4-1 のとおりに書く。同じ一覧を参照すると、抜けた値を見逃す
describe("選べる値", () => {
  it.each(["小説", "ビジネス", "技術書", "実用", "漫画", "エッセイ", "その他"])("ジャンル %s は保存できる", async (genre) => {
    await expect(insert({ genre })).resolves.toMatchObject([{ genre }]);
  });

  it.each(["want", "reading", "done"])("状態 %s は保存できる", async (status) => {
    await expect(insert({ status })).resolves.toMatchObject([{ status }]);
  });
});

describe("拒む値", () => {
  it.each([
    ["空のタイトル", { title: "" }, { constraint: "books_title_not_empty" }],
    ["タイトル 256文字", { title: "📚".repeat(256) }, { code: "22001" }],
    ["著者 256文字", { author: "あ".repeat(256) }, { code: "22001" }],
    ["出版社 256文字", { publisher: "あ".repeat(256) }, { code: "22001" }],
    ["一覧に無いジャンル", { genre: "詩" }, { constraint: "books_genre_in_list" }],
    ["3つ以外の状態", { status: "finished" }, { constraint: "books_status_in_list" }],
    ["読書中なのに読了日", { status: "reading", finished_on: "2026-12-20" }, { constraint: "books_finished_on_only_done" }],
    ["実在しない日付", { status: "done", finished_on: "2026-02-30" }, { code: "22008" }],
    ["評価 0", { rating: 0 }, { constraint: "books_rating_range" }],
    ["評価 6", { rating: 6 }, { constraint: "books_rating_range" }],
    ["感想 2001文字", { memo: "📚".repeat(2001) }, { constraint: "books_memo_length" }],
    ["持ち主なし", { owner_id: null }, { column: "owner_id" }],
    ["タイトルなし", { title: null }, { column: "title" }],
    ["状態なし", { status: null }, { column: "status" }],
  ])("%s は保存できない", async (_label, values, reason) => {
    await expect(insert(values)).rejects.toMatchObject({ cause: reason });
  });
});

describe("日時", () => {
  it("編集すると updated_at が進み、created_at は変わらない", async () => {
    // 現在時刻に頼ると差が出ないことがあるので、過去の日時で登録してから編集する
    const past = new Date("2020-01-01T00:00:00Z");
    const [saved] = await insert({ created_at: past, updated_at: past });
    const [updated] = await db.update(books).set({ title: "後" }).where(eq(books.id, saved.id)).returning();
    expect(updated.updated_at.getTime()).toBeGreaterThan(past.getTime());
    expect(updated.created_at).not.toEqual(past);
  });
});
