// @vitest-environment jsdom
// 登録・編集画面(S-3)の動きを固定する(画面設計書 2章・4章・6章)
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BookForm } from "./book-form";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

// jsdom は <dialog> の開閉を持たないので、open の付け外しだけを用意する
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  push.mockReset();
  replace.mockReset();
  fetchMock.mockReset();
});

const reply = (body: unknown, status: number) => Response.json(body, { status });
const field = (label: string) => screen.getByLabelText(label);
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body);

describe("登録", () => {
  it("初期値は「読みたい」で、読了日は入力できない", () => {
    render(<BookForm />);
    expect(field("読みたい")).toBeChecked();
    expect(field("読了日")).toBeDisabled();
  });

  it("タイトルだけで登録でき、その本の詳細に移る", async () => {
    fetchMock.mockResolvedValue(reply({ id: 7 }, 201));
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    click("保存");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/books/7"));
    expect(fetchMock.mock.calls[0]).toMatchObject([
      "/api/books",
      { method: "POST", headers: { "content-type": "application/json" } },
    ]);
    expect(sent()).toEqual({
      title: "こころ",
      author: "",
      genre: "",
      publisher: "",
      status: "want",
      finished_on: null,
      rating: null,
      memo: "",
    });
  });

  it("すべての項目を入力した値で送る", async () => {
    fetchMock.mockResolvedValue(reply({ id: 1 }, 201));
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    type("著者", "夏目漱石");
    type("ジャンル", "小説");
    type("出版社", "岩波書店");
    fireEvent.click(field("読了"));
    type("読了日", "2026-01-02");
    type("評価", "4");
    type("感想メモ", "1行目\n2行目");
    click("保存");
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(sent()).toEqual({
      title: "こころ",
      author: "夏目漱石",
      genre: "小説",
      publisher: "岩波書店",
      status: "done",
      finished_on: "2026-01-02",
      rating: 4,
      memo: "1行目\n2行目",
    });
  });

  it("「読了」以外に変えて保存すると、読了日は送らない", async () => {
    fetchMock.mockResolvedValue(reply({ id: 1 }, 201));
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    fireEvent.click(field("読了"));
    type("読了日", "2026-01-02");
    fireEvent.click(field("読書中"));
    click("保存");
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(sent()).toMatchObject({ status: "reading", finished_on: null });
  });

  it("送信中は保存も取り消しも押せず、2回送らない", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    click("保存");
    click("保存");
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "取り消し" })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("感想の文字数は、絵文字を1文字と数える。上限を超えても入力は止めない", () => {
    render(<BookForm />);
    type("感想メモ", "📚".repeat(2001));
    expect(screen.getByText("2001 / 2000")).toBeInTheDocument();
    expect(field("感想メモ")).not.toHaveAttribute("maxlength");
  });
});

describe("誤りと失敗", () => {
  it("条件に合わない入力は送らず、欄の下に理由を出して、入力を残す", () => {
    render(<BookForm />);
    type("著者", "夏目漱石");
    click("保存");
    expect(field("タイトル（必須）")).toHaveAccessibleDescription("タイトルを入力してください");
    expect(field("著者")).toHaveValue("夏目漱石");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("中途半端な日付は、読了日なしとして送らない", () => {
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    fireEvent.click(field("読了"));
    Object.defineProperty(field("読了日"), "validity", { value: { badInput: true } });
    click("保存");
    expect(field("読了日")).toHaveAccessibleDescription("読了日は正しい日付を入力してください");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["500", () => Promise.resolve(reply({ message: "内部の内容" }, 500)), "保存できませんでした。もう一度お試しください。"],
    ["返事なし", () => Promise.reject(new TypeError()), "保存できませんでした。もう一度お試しください。"],
    ["JSON でない", () => Promise.resolve(new Response("<html>", { status: 502 })), "保存できませんでした。もう一度お試しください。"],
    ["201 だが形が違う", () => Promise.resolve(reply({}, 201)), "保存できませんでした。もう一度お試しください。"],
    ["400(message のみ)", () => Promise.resolve(reply({ message: "送られたデータを読み取れません" }, 400)), "送られたデータを読み取れません"],
  ])("%s は画面の上部に知らせ、入力を残して押し直せる", async (_label, result, message) => {
    fetchMock.mockImplementation(result);
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    click("保存");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(field("タイトル（必須）")).toHaveValue("こころ");
    expect(screen.getByRole("button", { name: "保存" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("サーバーが返した項目の誤りを、欄の下に出す", async () => {
    fetchMock.mockResolvedValue(reply({ message: "x", errors: { author: "サーバーの理由" } }, 400));
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    click("保存");
    await waitFor(() => expect(field("著者")).toHaveAccessibleDescription("サーバーの理由"));
  });
});

describe("取り消し", () => {
  it("変更が無ければ、そのまま一覧に戻る", () => {
    render(<BookForm />);
    click("取り消し");
    expect(push).toHaveBeenCalledWith("/");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("変更があれば確認する。続けると入力が残り、破棄すると戻る", () => {
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    click("取り消し");
    expect(screen.getByRole("dialog")).toHaveTextContent("入力した内容を破棄しますか？");
    click("入力を続ける");
    expect(push).not.toHaveBeenCalled();
    expect(field("タイトル（必須）")).toHaveValue("こころ");

    click("取り消し");
    click("破棄する");
    expect(push).toHaveBeenCalledWith("/");
  });
});

describe("編集", () => {
  const book = {
    id: 7,
    title: "こころ",
    author: "夏目漱石",
    genre: "小説" as const,
    publisher: null,
    status: "done" as const,
    finished_on: "2026-01-02",
    rating: 4,
    memo: "1行目\n2行目",
    created_at: "2026-12-25T10:00:00+09:00",
    updated_at: "2026-12-25T10:00:00+09:00",
  };

  it("今の内容が入っている", () => {
    render(<BookForm book={book} />);
    expect(field("タイトル（必須）")).toHaveValue("こころ");
    expect(field("著者")).toHaveValue("夏目漱石");
    expect(field("ジャンル")).toHaveValue("小説");
    expect(field("出版社")).toHaveValue("");
    expect(field("読了")).toBeChecked();
    expect(field("読了日")).toHaveValue("2026-01-02");
    expect(field("評価")).toHaveValue("4");
    expect(field("感想メモ")).toHaveValue("1行目\n2行目");
  });

  it("PUT で8項目を送り、詳細に移る(履歴は置き換える)", async () => {
    fetchMock.mockResolvedValue(reply({ id: 7 }, 200));
    render(<BookForm book={book} />);
    type("タイトル（必須）", "坊っちゃん");
    type("評価", "");
    click("保存");
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/books/7"));
    expect(fetchMock.mock.calls[0]).toMatchObject(["/api/books/7", { method: "PUT" }]);
    expect(sent()).toEqual({
      title: "坊っちゃん",
      author: "夏目漱石",
      genre: "小説",
      publisher: "",
      status: "done",
      finished_on: "2026-01-02",
      rating: null,
      memo: "1行目\n2行目",
    });
  });

  it.each([
    ["404", () => Promise.resolve(reply({ message: "記録が見つかりません" }, 404)), "記録が見つかりません"],
    ["500", () => Promise.resolve(reply({ message: "内部の内容" }, 500)), "保存できませんでした。もう一度お試しください。"],
    ["返事なし", () => Promise.reject(new TypeError()), "保存できませんでした。もう一度お試しください。"],
  ])("%s は画面の上部に知らせ、入力を残す", async (_label, result, message) => {
    fetchMock.mockImplementation(result);
    render(<BookForm book={book} />);
    type("タイトル（必須）", "坊っちゃん");
    click("保存");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(field("タイトル（必須）")).toHaveValue("坊っちゃん");
    expect(screen.getByRole("button", { name: "保存" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("変更が無ければ、そのまま詳細に戻る", () => {
    render(<BookForm book={book} />);
    click("取り消し");
    expect(replace).toHaveBeenCalledWith("/books/7");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("変更があれば確認し、破棄すると何も送らず詳細に戻る", () => {
    render(<BookForm book={book} />);
    type("著者", "");
    click("取り消し");
    expect(replace).not.toHaveBeenCalled();
    click("破棄する");
    expect(replace).toHaveBeenCalledWith("/books/7");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("読了日の下限", () => {
  it("1900 年より前は送らず、欄の下に理由を出して、入力を残す", () => {
    render(<BookForm />);
    type("タイトル（必須）", "こころ");
    fireEvent.click(field("読了"));
    type("読了日", "0006-01-02");
    click("保存");
    expect(field("読了日")).toHaveAccessibleDescription("読了日は1900-01-01以降の日付を入力してください");
    expect(field("読了日")).toHaveValue("0006-01-02");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
