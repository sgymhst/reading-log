// 本の記録のテーブル定義(要件定義書 6-1)。列名は API の項目名と同じにして、名前の変換をしない。
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const GENRES = ["小説", "ビジネス", "技術書", "実用", "漫画", "エッセイ", "その他"] as const;
export const STATUSES = ["want", "reading", "done"] as const;

// CHECK 制約に固定の一覧を書くための部品。利用者の入力には使わない
const literalList = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value}'`).join(", "));

export const books = pgTable(
  "books",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    owner_id: text().notNull(),
    title: varchar({ length: 255 }).notNull(),
    author: varchar({ length: 255 }),
    genre: text({ enum: GENRES }),
    publisher: varchar({ length: 255 }),
    status: text({ enum: STATUSES }).notNull(),
    finished_on: date({ mode: "string" }),
    rating: integer(),
    memo: text(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("books_owner_id_index").on(table.owner_id),
    check("books_title_not_empty", sql`${table.title} <> ''`),
    check("books_genre_in_list", sql`${table.genre} in (${literalList(GENRES)})`),
    check("books_status_in_list", sql`${table.status} in (${literalList(STATUSES)})`),
    check("books_finished_on_only_done", sql`${table.finished_on} is null or ${table.status} = 'done'`),
    check("books_rating_range", sql`${table.rating} between 1 and 5`),
    check("books_memo_length", sql`char_length(${table.memo}) <= 2000`),
  ],
);
