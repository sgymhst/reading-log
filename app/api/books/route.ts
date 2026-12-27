// 本の一覧と登録(API 設計書 3章)
import { desc, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "../../../db/client";
import { books } from "../../../db/schema";
import { parseBookInput } from "../../../lib/book-input";
import { toBookResponse } from "../../../lib/book-response";
import { resolveOwner } from "../../../lib/owner";

const UNREADABLE = "送られたデータを読み取れません";

// 持ち主を決めて処理し、どの返事にも cookie を付ける。失敗の内部の内容は返さない
async function withOwner(request: NextRequest, handle: (ownerId: string) => Promise<NextResponse>) {
  const owner = resolveOwner(request);
  let response: NextResponse;
  try {
    response = await handle(owner.ownerId);
  } catch (error) {
    console.error("api/books", error instanceof Error ? (error.cause ?? error) : error);
    response = NextResponse.json({ message: "サーバーでエラーが発生しました" }, { status: 500 });
  }
  owner.setCookie(response);
  return response;
}

export async function GET(request: NextRequest) {
  return withOwner(request, async (ownerId) => {
    const rows = await getDb()
      .select()
      .from(books)
      .where(eq(books.owner_id, ownerId))
      .orderBy(desc(books.created_at), desc(books.id));
    return NextResponse.json({ books: rows.map(toBookResponse) });
  });
}

export async function POST(request: NextRequest) {
  // 他のサイトのフォームは、この形式で送れない。通すと、cookie の無い送信として新しい ID を返し、
  // 元の cookie が上書きされて記録にたどり着けなくなる。そのため cookie を付ける前に拒む
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return NextResponse.json({ message: UNREADABLE }, { status: 400 });
  }

  return withOwner(request, async (ownerId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ message: UNREADABLE }, { status: 400 });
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
