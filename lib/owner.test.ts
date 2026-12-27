// 持ち主の見分け方を固定する(要件定義書 6-3)
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OWNER_COOKIE, resolveOwner } from "./owner";

// cookie の値を指定して1回アクセスし、持ち主の ID と、返事に付く cookie を返す
function access(token?: string) {
  const headers: HeadersInit = token === undefined ? {} : { cookie: `${OWNER_COOKIE}=${token}` };
  const owner = resolveOwner(new NextRequest("http://127.0.0.1/api/books", { headers }));
  const response = NextResponse.json({});
  owner.setCookie(response);
  return { ownerId: owner.ownerId, cookie: response.cookies.get(OWNER_COOKIE)! };
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("持ち主の ID", () => {
  it("cookie が無ければ、長いランダムな値を発行する。DB に使うのはそのハッシュ値", () => {
    const { ownerId, cookie } = access();
    expect(cookie.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ownerId).toBe(sha256(cookie.value));
    expect(ownerId).not.toContain(cookie.value);
  });

  it("同じ cookie なら同じ持ち主になり、cookie の値は変わらない", () => {
    const first = access();
    const second = access(first.cookie.value);
    expect(second.ownerId).toBe(first.ownerId);
    expect(second.cookie.value).toBe(first.cookie.value);
  });

  it("別のブラウザ(cookie なし)は、別の持ち主になる", () => {
    expect(access().ownerId).not.toBe(access().ownerId);
  });

  it.each([
    ["短い値", "1"],
    ["使えない文字を含む値", `${"a".repeat(42)}!`],
    ["長すぎる値", "a".repeat(44)],
  ])("こちらが発行した形でない cookie(%s)は使わず、作り直す", (_label, token) => {
    const { ownerId, cookie } = access(token);
    expect(cookie.value).not.toBe(token);
    expect(ownerId).not.toBe(sha256(token));
  });
});

describe("cookie の設定", () => {
  it("JavaScript から読めず、他のサイトからの送信を制限し、400日残る", () => {
    expect(access().cookie).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 400 * 24 * 60 * 60,
    });
  });

  it.each([
    ["production", true],
    ["development", false],
  ])("%s では secure=%s", (env, secure) => {
    vi.stubEnv("NODE_ENV", env);
    expect(access().cookie.secure ?? false).toBe(secure);
  });
});
