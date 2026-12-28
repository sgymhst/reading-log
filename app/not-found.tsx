// 存在しない URL の画面
import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1>ページが見つかりません</h1>
      <p>
        <Link href="/">一覧へ戻る</Link>
      </p>
    </main>
  );
}
