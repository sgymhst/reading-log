// DB の行を、API で返す記録の形にする(API 設計書 2章)
import type { books } from "../db/schema";

// 日時を日本時間の "2026-12-25T10:00:00+09:00" の形にする
const toJapanTime = (date: Date) =>
  `${new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 19)}+09:00`;

// 返す項目を名前で並べる。owner_id は返さない
export const toBookResponse = (row: typeof books.$inferSelect) => ({
  id: row.id,
  title: row.title,
  author: row.author,
  genre: row.genre,
  publisher: row.publisher,
  status: row.status,
  finished_on: row.finished_on,
  rating: row.rating,
  memo: row.memo,
  created_at: toJapanTime(row.created_at),
  updated_at: toJapanTime(row.updated_at),
});
