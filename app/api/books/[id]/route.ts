// 1件の取得、編集、削除(API 設計書 3章)
import { and, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "../../../../db/client";
import { books } from "../../../../db/schema";
import { parseBookInput } from "../../../../lib/book-input";
import { toBookResponse } from "../../../../lib/book-response";
import { isJsonRequest, unreadable } from "../../../../lib/json-request";
import { withOwner } from "../../../../lib/with-owner";

// 無い番号、他の人の番号、番号でない文字は、どれも同じ返事にする(記録があることを知らせない)
const notFound = () => NextResponse.json({ message: "記録が見つかりません" }, { status: 404 });

// DB の id は 32 ビットの整数。範囲の外を渡すと DB のエラー(500)になるので、ここで除く
function parseId(value: string) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 2147483647 ? id : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(request, async (ownerId) => {
    const id = parseId((await params).id);
    if (id === null) return notFound();

    const [row] = await getDb()
      .select()
      .from(books)
      .where(and(eq(books.id, id), eq(books.owner_id, ownerId)));
    return row ? NextResponse.json(toBookResponse(row)) : notFound();
  });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isJsonRequest(request)) return unreadable();

  return withOwner(request, async (ownerId) => {
    const id = parseId((await params).id);
    if (id === null) return notFound();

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

    // 8項目だけを置き換える。updated_at は schema の $onUpdate が入れる
    const [row] = await getDb()
      .update(books)
      .set(input.value)
      .where(and(eq(books.id, id), eq(books.owner_id, ownerId)))
      .returning();
    return row ? NextResponse.json(toBookResponse(row)) : notFound();
  });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(request, async (ownerId) => {
    const id = parseId((await params).id);
    if (id === null) return notFound();

    // 持ち主の条件を DELETE 自体に入れる。消せた行が無ければ 404
    const deleted = await getDb()
      .delete(books)
      .where(and(eq(books.id, id), eq(books.owner_id, ownerId)))
      .returning({ id: books.id });
    return deleted.length > 0 ? new NextResponse(null, { status: 204 }) : notFound();
  });
}
