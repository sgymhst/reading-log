// API の共通の枠。持ち主を決めて処理し、どの返事にも cookie を付ける。失敗の内部の内容は返さない
import { type NextRequest, NextResponse } from "next/server";
import { resolveOwner } from "./owner";

export async function withOwner(request: NextRequest, handle: (ownerId: string) => Promise<NextResponse>) {
  const owner = resolveOwner(request);
  let response: NextResponse;
  try {
    response = await handle(owner.ownerId);
  } catch (error) {
    console.error(request.nextUrl.pathname, error instanceof Error ? (error.cause ?? error) : error);
    response = NextResponse.json({ message: "サーバーでエラーが発生しました" }, { status: 500 });
  }
  // 返事は持ち主ごとに違うので、共有キャッシュにもブラウザにも残さない
  response.headers.set("Cache-Control", "private, no-store");
  owner.setCookie(response);
  return response;
}
