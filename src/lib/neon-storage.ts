import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { readNeonStorageEnv } from "@/server/config/env";
import { PRODUCT_IMAGES_BUCKET } from "@/server/modules/storage/product-images";

export function createNeonStorageClient() {
  const env = readNeonStorageEnv();
  return new S3Client({
    endpoint: env.AWS_ENDPOINT_URL_S3,
    region: env.AWS_REGION,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
  });
}

export async function uploadProductImage(key: string, bytes: Uint8Array, contentType: string) {
  const env = readNeonStorageEnv();
  await createNeonStorageClient().send(new PutObjectCommand({
    Bucket: PRODUCT_IMAGES_BUCKET,
    Key: key,
    Body: bytes,
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
    IfNoneMatch: "*",
  }));
  return `${env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "")}/${PRODUCT_IMAGES_BUCKET}/${key}`;
}
