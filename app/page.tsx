import Link from "next/link";
import { Suspense } from "react";
import { BookList } from "./book-list";

export default function Home() {
  return (
    <main>
      <div className="bar">
        <h1>読書記録</h1>
        <Link className="button primary" href="/books/new">
          本を登録
        </Link>
      </div>
      {/* URL の検索語はブラウザで読むので、Suspense で囲む */}
      <Suspense fallback={<p>読み込み中です</p>}>
        <BookList />
      </Suspense>
    </main>
  );
}
