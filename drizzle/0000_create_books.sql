CREATE TABLE "books" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "books_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"owner_id" text NOT NULL,
	"title" varchar(255) NOT NULL,
	"author" varchar(255),
	"genre" text,
	"publisher" varchar(255),
	"status" text NOT NULL,
	"finished_on" date,
	"rating" integer,
	"memo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "books_title_not_empty" CHECK ("books"."title" <> ''),
	CONSTRAINT "books_genre_in_list" CHECK ("books"."genre" in ('小説', 'ビジネス', '技術書', '実用', '漫画', 'エッセイ', 'その他')),
	CONSTRAINT "books_status_in_list" CHECK ("books"."status" in ('want', 'reading', 'done')),
	CONSTRAINT "books_finished_on_only_done" CHECK ("books"."finished_on" is null or "books"."status" = 'done'),
	CONSTRAINT "books_rating_range" CHECK ("books"."rating" between 1 and 5),
	CONSTRAINT "books_memo_length" CHECK (char_length("books"."memo") <= 2000)
);
--> statement-breakpoint
CREATE INDEX "books_owner_id_index" ON "books" USING btree ("owner_id");