// 水槽の状態の決まり(画面設計書 7章)。冊数と日数の境目を固定する
import { describe, expect, it } from "vitest";
import { tankState } from "./tank-state";

const now = new Date("2026-12-29T12:00:00+09:00");
const DAY = 24 * 60 * 60 * 1000;
// days 日前に更新した記録
const book = (status = "done", days = 0) => ({ status, updated_at: new Date(now.getTime() - days * DAY).toISOString() });
const done = (count: number) => Array.from({ length: count }, () => book());

describe("豪華さ", () => {
  it.each([
    [0, ["orange"], []],
    [2, ["orange"], []],
    [3, ["orange"], ["stone"]],
    [4, ["orange"], ["stone"]],
    [5, ["orange", "blue"], ["stone", "shell"]],
    [9, ["orange", "blue"], ["stone", "shell"]],
    [10, ["orange", "blue", "pink"], ["stone", "shell", "coral"]],
    [14, ["orange", "blue", "pink"], ["stone", "shell", "coral"]],
    [15, ["orange", "blue", "pink", "yellow"], ["stone", "shell", "coral", "chest"]],
    [19, ["orange", "blue", "pink", "yellow"], ["stone", "shell", "coral", "chest"]],
    [20, ["orange", "blue", "pink", "yellow"], ["stone", "shell", "coral", "chest", "ship"]],
    [29, ["orange", "blue", "pink", "yellow"], ["stone", "shell", "coral", "chest", "ship"]],
    [30, ["orange", "blue", "pink", "yellow"], ["stone", "shell", "coral", "chest", "ship", "palace"]],
  ])("読了 %i 冊", (count, fish, items) => {
    expect(tankState(done(count), now)).toMatchObject({ fish, items });
  });

  it("読みたい本と読書中の本は数えない", () => {
    const books = [...done(2), book("want"), book("reading")];
    expect(tankState(books, now).items).toEqual([]);
  });
});

describe("汚れ", () => {
  it.each([
    [0, 0],
    [13, 0],
    [14, 1],
    [29, 1],
    [30, 2],
  ])("最後の更新から %i 日", (days, dirt) => {
    expect(tankState([book("done", days)], now).dirt).toBe(dirt);
  });

  it("14日に少し足りなければ、まだきれい", () => {
    expect(tankState([book("done", 14 - 1 / 1440)], now).dirt).toBe(0);
  });

  it("一番新しい更新で決める。読了でない記録の更新でもきれいになる", () => {
    const books = [book("done", 40), book("want", 1), book("done", 20)];
    expect(tankState(books, now).dirt).toBe(0);
  });

  it("記録が無ければきれい", () => {
    expect(tankState([], now).dirt).toBe(0);
  });

  it("API が返す日本時間の形の日時を読める", () => {
    expect(tankState([{ status: "done", updated_at: "2026-12-15T12:00:00+09:00" }], now).dirt).toBe(1);
  });
});
