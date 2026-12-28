"use client";

// 画面の描画中に想定外の例外が起きたときの画面。内部の内容は出さない
import Link from "next/link";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main>
      <div className="banner" role="alert">
        <p>問題が起きました。</p>
        <button type="button" className="button" onClick={() => retry()}>
          やり直す
        </button>
      </div>
      <p>
        <Link href="/">一覧へ戻る</Link>
      </p>
    </main>
  );
}
