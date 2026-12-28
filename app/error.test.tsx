// @vitest-environment jsdom
// 想定外の失敗の画面。画面の操作では起こしにくいので、部品として確かめる
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

afterEach(cleanup);

describe("想定外の失敗の画面", () => {
  it("日本語で知らせ、内部の内容は出さず、一覧へのリンクがある", () => {
    render(<ErrorPage error={new Error("内部の内容")} retry={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("問題が起きました");
    expect(document.body).not.toHaveTextContent("内部の内容");
    expect(screen.getByRole("link", { name: "一覧へ戻る" })).toHaveAttribute("href", "/");
  });

  it("「やり直す」を押すと、やり直す", () => {
    const retry = vi.fn();
    render(<ErrorPage error={new Error("x")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "やり直す" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
