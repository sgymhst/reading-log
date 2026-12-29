// 記録の持ち主をブラウザごとに見分ける(要件定義書 6-3)。
// cookie には推測できないランダムな値を入れ、DB にはそのハッシュ値だけを保存する。
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const OWNER_COOKIE = "owner";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

// 32バイトを base64url にすると43文字になる。これ以外の形の値は、こちらが発行したものではないので使わない
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function resolveOwner(request: NextRequest) {
  const current = request.cookies.get(OWNER_COOKIE)?.value;
  const issued = Boolean(current && TOKEN_PATTERN.test(current));
  const token = issued ? current! : randomBytes(32).toString("base64url");

  return {
    // こちらが発行した形の cookie を持って来たか
    issued,
    // DB の owner_id に使う値
    ownerId: createHash("sha256").update(token).digest("hex"),
    // 返事に cookie を付ける。毎回付け直して、期限を延ばす
    setCookie(response: NextResponse) {
      response.cookies.set({
        name: OWNER_COOKIE,
        value: token,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: MAX_AGE_SECONDS,
      });
    },
  };
}
