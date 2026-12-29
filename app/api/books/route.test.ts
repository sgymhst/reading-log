// 本の一覧・検索と登録の API を固定する(API 設計書 2・3・5章)。テスト用の DB を使う
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as client from "../../../db/client";
import { books } from "../../../db/schema";
import { GET, POST } from "./route";

const URL_BOOKS = "http://127.0.0.1/api/books";
const alice = "a".repeat(43);
const bob = "b".repeat(43);
const input = {
  title: "こころ",
  author: "夏目漱石",
  genre: "小説",
  publisher: null,
  status: "done",
  finished_on: "2026-12-20",
  rating: 4,
  memo: "1行目\n2行目",
};

const cookie = (token: string) => ({ cookie: `owner=${token}` });
const list = (token: string) => GET(new NextRequest(URL_BOOKS, { headers: cookie(token) }));
const post = (body: string, token = alice, contentType = "application/json") =>
  POST(
    new NextRequest(URL_BOOKS, {
      method: "POST",
      headers: { ...cookie(token), "content-type": contentType },
      body,
    }),
  );
const register = (values: Record<string, unknown> = {}, token = alice) =>
  post(JSON.stringify({ ...input, ...values }), token);
const titles = async (token: string) =>
  ((await (await list(token)).json()).books as { title: string }[]).map((book) => book.title);
const rows = () => client.getDb().select().from(books);

beforeEach(async () => {
  vi.restoreAllMocks();
  await client.getDb().delete(books);
});

afterAll(async () => {
  await client.getDb().$client.end();
});

describe("POST /api/books", () => {
  it("201 と、保存した記録の全項目を返す。owner_id は返さない", async () => {
    const response = await register();
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toEqual({
      ...input,
      id: expect.any(Number),
      created_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/),
      updated_at: body.created_at,
    });
    // 文字列の日時が、DB の日時と同じ瞬間を指す(秒より下は切り捨て)
    const [saved] = await rows();
    expect(Date.parse(body.created_at)).toBe(Math.floor(saved.created_at.getTime() / 1000) * 1000);
  });

  it("DB には cookie の値ではなく、ハッシュ値が入る", async () => {
    await register();
    const [saved] = await rows();
    expect(saved.owner_id).toBe(createHash("sha256").update(alice).digest("hex"));
  });

  it("本文の owner_id と id は使わない", async () => {
    const body = await (await register({ owner_id: "other", id: 999 })).json();
    expect(body.id).not.toBe(999);
    const [saved] = await rows();
    expect(saved.owner_id).not.toBe("other");
  });

  it("誤った入力は、項目ごとの理由と 400 を返し、保存しない", async () => {
    const response = await register({ title: "　", rating: 6 });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message: "入力内容を確認してください",
      errors: { title: "タイトルを入力してください", rating: "評価は1〜5から選んでください" },
    });
    expect(await rows()).toHaveLength(0);
  });

  it.each([
    ["壊れた JSON", "{"],
    ["空の本文", ""],
    ["8項目が揃っていない", JSON.stringify({ title: "こころ" })],
  ])("%s は 400(message のみ)", async (_label, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: "送られたデータを読み取れません" });
    expect(await rows()).toHaveLength(0);
  });

  it("フォームから送れる形式は拒み、cookie を発行しない", async () => {
    const response = await post(JSON.stringify(input), alice, "text/plain");
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await rows()).toHaveLength(0);
  });
});

describe("GET /api/books", () => {
  it("記録が無ければ、空の一覧を返す", async () => {
    const response = await list(alice);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ books: [] });
  });

  it("新しく登録した順に返す。同じ日時なら id の大きい順", async () => {
    const owner_id = createHash("sha256").update(alice).digest("hex");
    const at = (title: string, day: number) => ({
      owner_id,
      title,
      status: "want" as const,
      created_at: new Date(Date.UTC(2026, 0, day)),
    });
    // 登録の順と日時の順をずらして、id の順だけでは通らないようにする
    await client.getDb().insert(books).values([at("新しい", 3), at("同じ日の1", 2), at("同じ日の2", 2)]);
    await client.getDb().insert(books).values(at("古い", 1));
    expect(await titles(alice)).toEqual(["新しい", "同じ日の2", "同じ日の1", "古い"]);
  });

  it("他の人の記録は出ない", async () => {
    await register({ title: "Aの本" }, alice);
    await register({ title: "Bの本" }, bob);
    expect(await titles(alice)).toEqual(["Aの本"]);
    expect(await titles(bob)).toEqual(["Bの本"]);
  });

  it.each([
    ["cookie が無い", {}],
    ["発行した形でない cookie を持つ", cookie("short")],
  ])("%s読み込みには、ID を発行しない", async (_label, headers: HeadersInit) => {
    await register();
    const response = await GET(new NextRequest(URL_BOOKS, { headers }));
    expect(await response.json()).toEqual({ books: [] });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("cookie の無い登録には、新しい ID を発行する", async () => {
    const response = await POST(
      new NextRequest(URL_BOOKS, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("set-cookie")).toMatch(/^owner=[A-Za-z0-9_-]{43};.*HttpOnly/i);
  });

  it("cookie を持つ読み込みには、同じ ID を付け直して期限を延ばす", async () => {
    expect((await list(alice)).headers.get("set-cookie")).toContain(`owner=${alice};`);
  });
});

describe("サーバー側の失敗", () => {
  it("500 を返し、内部の内容は返さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(client, "getDb").mockImplementation(() => {
      throw new Error("password authentication failed");
    });
    const response = await list(alice);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: "サーバーでエラーが発生しました" });
    vi.restoreAllMocks();
  });
});

describe("返事のキャッシュ", () => {
  it("持ち主ごとに違う返事は、成功も失敗もキャッシュさせない", async () => {
    expect((await list(alice)).headers.get("cache-control")).toBe("private, no-store");
    expect((await register()).headers.get("cache-control")).toBe("private, no-store");

    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(client, "getDb").mockImplementation(() => {
      throw new Error("失敗");
    });
    const failed = await list(alice);
    expect(failed.status).toBe(500);
    expect(failed.headers.get("cache-control")).toBe("private, no-store");
    vi.restoreAllMocks();
  });
});

describe("読了日の下限(登録)", () => {
  it("1900 年より前は 400 で、保存しない", async () => {
    const response = await register({ finished_on: "1899-12-31" });
    expect(response.status).toBe(400);
    expect((await response.json()).errors).toEqual({
      finished_on: "読了日は1900-01-01以降の日付を入力してください",
    });
    expect(await rows()).toEqual([]);
  });
});

describe("GET /api/books?q=", () => {
  const search = async (q: string, token = alice) => {
    const url = `${URL_BOOKS}?q=${encodeURIComponent(q)}`;
    const response = await GET(new NextRequest(url, { headers: cookie(token) }));
    expect(response.status).toBe(200);
    return ((await response.json()).books as { title: string }[]).map((book) => book.title);
  };
  const plain = { author: null, genre: null, publisher: null, memo: null };

  it.each([
    ["title", "ころ"],
    ["author", "漱石"],
    ["publisher", "波書"],
    ["memo", "先生"],
    ["genre", "技術"],
  ])("%s の部分一致で探せる", async (field, keyword) => {
    const values = { title: "こころ", author: "夏目漱石", publisher: "岩波書店", memo: "先生の手紙", genre: "技術書" };
    await register({ ...plain, title: "別の本" });
    await register({ ...plain, title: "当たり", [field]: values[field as keyof typeof values] });
    expect(await search(keyword)).toEqual([field === "title" ? "こころ" : "当たり"]);
  });

  it("英字の大文字と小文字は区別せず、前後の空白(全角も)は無視する", async () => {
    await register({ ...plain, title: "React入門" });
    expect(await search("　 rEACT ")).toEqual(["React入門"]);
  });

  it("空や空白だけなら全件を、新しい順で返す", async () => {
    await register({ ...plain, title: "1冊目" });
    await register({ ...plain, title: "2冊目" });
    for (const q of ["", " 　 "]) expect(await search(q)).toEqual(["2冊目", "1冊目"]);
  });

  it.each(["%", "_", "\\"])("「%s」は普通の文字として探す", async (mark) => {
    await register({ ...plain, title: "記号なし" });
    await register({ ...plain, title: `記号${mark}あり` });
    expect(await search(mark)).toEqual([`記号${mark}あり`]);
  });

  it("他の人の記録は、どの項目が一致しても出ない", async () => {
    await register({ title: "こころ" });
    expect(await search("こころ", bob)).toEqual([]);
    expect(await search("漱石", bob)).toEqual([]);
  });

  it("該当が無ければ空。NUL 文字を含んでもエラーにしない", async () => {
    await register();
    expect(await search("無い言葉")).toEqual([]);
    expect(await search("こ\u0000")).toEqual([]);
  });
});
