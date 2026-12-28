import { BookEdit } from "../../book-edit";

export default async function EditBookPage({ params }: PageProps<"/books/[id]/edit">) {
  const { id } = await params;
  return (
    <main>
      <BookEdit key={id} id={id} />
    </main>
  );
}
