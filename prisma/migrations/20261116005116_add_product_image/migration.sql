ALTER TABLE "products" ADD COLUMN     "image_mime" TEXT,
ADD COLUMN     "image_name" TEXT,
ADD COLUMN     "image_size" INTEGER;

ALTER TABLE "products" ADD CONSTRAINT "products_image_check" CHECK (
  ("image_name" IS NULL AND "image_mime" IS NULL AND "image_size" IS NULL)
  OR (
    "image_name" IS NOT NULL
    AND "image_mime" IN ('image/jpeg', 'image/png')
    AND "image_size" BETWEEN 1 AND 5242880
  )
);