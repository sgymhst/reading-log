// 登録と編集で共通の、送られたデータの受け取り(API 設計書 1章・5章)
import { type NextRequest, NextResponse } from "next/server";

export const unreadable = () => NextResponse.json({ message: "送られたデータを読み取れません" }, { status: 400 });

// 他のサイトのフォームは、この形式で送れない。通すと、cookie の無い送信として新しい ID を返し、
// 元の cookie が上書きされて記録にたどり着けなくなる。そのため cookie を付ける前に確かめる
export const isJsonRequest = (request: NextRequest) =>
  request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
