-- Product videos (YouTube links shown after the photos in the gallery). Additive: existing rows get [].
ALTER TABLE "Product" ADD COLUMN "videos" JSONB NOT NULL DEFAULT '[]';
