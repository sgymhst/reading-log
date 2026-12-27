// 1件の取得(API 設計書 3章)
import { and, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "../../../../db/client";
import { books } from "../../../../db/schema";
import { toBookResponse } from "../../../../lib/book-response";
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
