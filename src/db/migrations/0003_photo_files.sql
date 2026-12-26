CREATE TABLE "photo_files" (
	"key" text NOT NULL,
	"width" integer NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "photo_files_key_width_pk" PRIMARY KEY("key","width")
);
