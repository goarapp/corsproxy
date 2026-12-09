import { S3Client, PutObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { Readable } from "node:stream";

/** MEGA S3-compatible storage used for private proxy archives and sessions. */
export function getMegaS3Client(): S3Client {
  const endpoint = process.env.MEGA_S3_ENDPOINT;
  const accessKey = process.env.MEGA_S3_ACCESS_KEY;
  const secretKey = process.env.MEGA_S3_SECRET_KEY;
  const region = process.env.MEGA_S3_REGION || "eu-central-1";
  if (!endpoint || !accessKey || !secretKey) {
    throw new Error("MEGA S3 credentials missing: set MEGA_S3_ENDPOINT, MEGA_S3_ACCESS_KEY, MEGA_S3_SECRET_KEY");
  }
  return new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    forcePathStyle: true,
  });
}

export function getMegaS3Bucket(): string {
  return process.env.MEGA_S3_BUCKET || "megabucket";
}

export async function megaStoragePut(
  key: string,
  data: Buffer | Uint8Array | string | Readable,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string } | null> {
  try {
    const client = getMegaS3Client();
    const endpoint = process.env.MEGA_S3_ENDPOINT || "";
    const body = typeof data === "string" ? Buffer.from(data, "utf-8") : data;
    await client.send(new PutObjectCommand({ Bucket: getMegaS3Bucket(), Key: key, Body: body, ContentType: contentType }));
    return { key, url: `${endpoint}/${getMegaS3Bucket()}/${key}` };
  } catch (error) {
    console.error("[MegaStorage] Upload failed for", key, error);
    return null;
  }
}

export async function megaStorageTest(): Promise<boolean> {
  try {
    await getMegaS3Client().send(new HeadBucketCommand({ Bucket: getMegaS3Bucket() }));
    return true;
  } catch (error) {
    console.error("[MegaStorage] Connectivity test failed:", error);
    return false;
  }
}
