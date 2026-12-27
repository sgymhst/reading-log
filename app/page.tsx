import Link from "next/link";
import { BookList } from "./book-list";

export default function Home() {
  return (
    <main>
      <div className="bar">
        <h1>読書記録</h1>
        <Link className="button" href="/books/new">
          本を登録
        </Link>
      </div>
      <BookList />
    </main>
  );
}
