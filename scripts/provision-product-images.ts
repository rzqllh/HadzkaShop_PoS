import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { createNeonStorageClient } from "../src/lib/neon-storage";
import { PRODUCT_IMAGES_BUCKET } from "../src/server/modules/storage/product-images";

async function main() {
  await createNeonStorageClient().send(new HeadBucketCommand({ Bucket: PRODUCT_IMAGES_BUCKET }));
  console.info("product_images_bucket_ready", { bucket: PRODUCT_IMAGES_BUCKET });
}
main().catch(() => {
  console.error("product_images_bucket_unavailable");
  process.exitCode = 1;
});
