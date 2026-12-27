// 1件を取得する API を固定する(API 設計書 3章、要件定義書 4-4)。テスト用の DB を使う
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as client from "../../../../db/client";
import { books } from "../../../../db/schema";
import { GET } from "./route";

const alice = "a".repeat(43);
const bob = "b".repeat(43);
const get = (id: string | number, token = alice) =>
  GET(new NextRequest(`http://127.0.0.1/api/books/${id}`, { headers: { cookie: `owner=${token}` } }), {
    params: Promise.resolve({ id: String(id) }),
  });

async function insert() {
  const [row] = await client
    .getDb()
    .insert(books)
    .values({
      owner_id: createHash("sha256").update(alice).digest("hex"),
      title: "こころ",
      author: "夏目漱石",
      genre: "小説",
      publisher: "岩波書店",
      status: "done",
      finished_on: "2026-12-20",
      rating: 4,
      memo: "1行目\n2行目",
      created_at: new Date("2026-12-25T01:00:00Z"),
      updated_at: new Date("2026-12-26T15:30:00Z"),
    })
    .returning();
  return row;
}

beforeEach(async () => {
  vi.restoreAllMocks();
  await client.getDb().delete(books);
});

afterAll(async () => {
  await client.getDb().$client.end();
});

describe("GET /api/books/{id}", () => {
  it("自分の記録は、全項目を返す。owner_id は返さない", async () => {
    const { id } = await insert();
    const response = await get(id);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id,
      title: "こころ",
      author: "夏目漱石",
      genre: "小説",
      publisher: "岩波書店",
      status: "done",
      finished_on: "2026-12-20",
      rating: 4,
      memo: "1行目\n2行目",
      created_at: "2026-12-25T10:00:00+09:00",
      updated_at: "2026-12-27T00:30:00+09:00",
    });
  });

  it("他の人の記録と、無い番号は、同じ 404 を返す", async () => {
    const { id } = await insert();
    for (const response of [await get(id, bob), await get(id + 1000)]) {
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ message: "記録が見つかりません" });
    }
  });

  it.each(["abc", "0", "-1", "1.5", "1e0", "01", "", "2147483648", "99999999999999999999"])(
    "番号でない値「%s」は、DB を使わずに 404",
    async (value) => {
      const getDb = vi.spyOn(client, "getDb");
      expect((await get(value)).status).toBe(404);
      expect(getDb).not.toHaveBeenCalled();
      getDb.mockRestore();
    },
  );

  it("DB の番号の最大値は、エラーにせず 404", async () => {
    expect((await get("2147483647")).status).toBe(404);
  });

  it("サーバー側の失敗は 500 で、内部の内容は返さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(client, "getDb").mockImplementation(() => {
      throw new Error("password authentication failed");
    });
    const response = await get(1);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: "サーバーでエラーが発生しました" });
    vi.restoreAllMocks();
  });
});
