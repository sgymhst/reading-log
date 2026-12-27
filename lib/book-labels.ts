// 画面で使う表示の言葉(画面設計書)
import type { STATUSES } from "./book-options";

export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  want: "読みたい",
  reading: "読書中",
  done: "読了",
};

export const formatRating = (rating: number | null) =>
  rating === null ? "未評価" : "★".repeat(rating) + "☆".repeat(5 - rating);
