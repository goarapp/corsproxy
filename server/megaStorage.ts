import { S3Client, PutObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

import { Readable } from "node:stream";

/**
 * MEGA S3 Storage Module
 * Uses the AWS SDK with MEGA's S3-compatible endpoint.
 */

function getS3Client(): S3Client {
  const endpoint = process.env.MEGA_S3_ENDPOINT;
  const accessKey = process.env.MEGA_S3_ACCESS_KEY;
  const secretKey = process.env.MEGA_S3_SECRET_KEY;
  const region = process.env.MEGA_S3_REGION || "eu-central-1";

  if (!endpoint || !accessKey || !secretKey) {
    throw new Error(
      "MEGA S3 credentials missing: set MEGA_S3_ENDPOINT, MEGA_S3_ACCESS_KEY, MEGA_S3_SECRET_KEY"
    );
  }

  return new S3Client({
    endpoint,
    region,
    credentials: {
      accessKeyId: accessKey,
      secretAccessKey: secretKey,
    },
    forcePathStyle: true, // Required for S3-compatible services
  });
}

/**
 * Upload data to MEGA S3 bucket.
 * Returns the object key on success, null on failure.
 */
export async function megaStoragePut(
  key: string,
  data: Buffer | Uint8Array | string | Readable,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string } | null> {
  try {
    const client = getS3Client();
    const bucket = process.env.MEGA_S3_BUCKET || "megabucket";
    const endpoint = process.env.MEGA_S3_ENDPOINT || "";

    const body = typeof data === "string" ? Buffer.from(data, "utf-8") : data;

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );

    // Construct the URL
    const url = `${endpoint}/${bucket}/${key}`;
    return { key, url };
  } catch (error) {
    console.error("[MegaStorage] Upload failed for", key, error);
    return null;
  }
}

/**
 * Test connectivity to the MEGA S3 bucket.
 * Returns true if the bucket is accessible.
 */
export async function megaStorageTest(): Promise<boolean> {
  try {
    const client = getS3Client();
    const bucket = process.env.MEGA_S3_BUCKET || "megabucket";

    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    return true;
  } catch (error) {
    console.error("[MegaStorage] Connectivity test failed:", error);
    return false;
  }
}
