import { BookDetail } from "../book-detail";

export default async function BookPage({ params }: PageProps<"/books/[id]">) {
  const { id } = await params;
  return (
    <main>
      <BookDetail id={id} />
    </main>
  );
}
