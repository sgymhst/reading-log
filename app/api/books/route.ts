// 本の一覧・検索と登録(API 設計書 3章)
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "../../../db/client";
import { books } from "../../../db/schema";
import { parseBookInput } from "../../../lib/book-input";
import { toBookResponse } from "../../../lib/book-response";
import { isJsonRequest, unreadable } from "../../../lib/json-request";
import { withOwner } from "../../../lib/with-owner";

// タイトル、著者、ジャンル、出版社、感想メモの部分一致。% と _ と \ は、普通の文字として探す
function matches(keyword: string) {
  const pattern = `%${keyword.replace(/[\\%_]/g, "\\$&")}%`;
  return or(...[books.title, books.author, books.genre, books.publisher, books.memo].map((column) => ilike(column, pattern)));
}

export async function GET(request: NextRequest) {
  return withOwner(request, async (ownerId) => {
    const keyword = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    // NUL 文字は保存できないので一致する本は無い。DB に渡すとエラーになる
    if (keyword.includes("\u0000")) return NextResponse.json({ books: [] });

    const rows = await getDb()
      .select()
      .from(books)
      .where(and(eq(books.owner_id, ownerId), keyword ? matches(keyword) : undefined))
      .orderBy(desc(books.created_at), desc(books.id));
    return NextResponse.json({ books: rows.map(toBookResponse) });
  });
}

export async function POST(request: NextRequest) {
  if (!isJsonRequest(request)) return unreadable();

  return withOwner(request, async (ownerId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return unreadable();
    }

    const input = parseBookInput(body);
    if (!input.ok) {
      return NextResponse.json({ message: input.message, errors: input.errors }, { status: 400 });
    }

    // input.value には8項目しか無い。持ち主は cookie から決める
    const [row] = await getDb()
      .insert(books)
      .values({ ...input.value, owner_id: ownerId })
      .returning();
    return NextResponse.json(toBookResponse(row), { status: 201 });
  });
}
