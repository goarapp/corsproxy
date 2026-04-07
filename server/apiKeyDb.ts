import { eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { apiKeys } from "../drizzle/schema";
import { nanoid } from "nanoid";

/**
 * Generate a new API key with a "cpx_" prefix.
 */
export async function generateApiKey(label?: string) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const key = `cpx_${nanoid(32)}`;

  await db.insert(apiKeys).values({
    key,
    label: label || null,
  });

  // Fetch the inserted key to return full data
  const result = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.key, key))
    .limit(1);

  return result[0];
}

/**
 * Look up an API key by its string value.
 */
export async function getApiKeyByKey(key: string) {
  const db = await getDb();
  if (!db) {
    return null;
  }

  const result = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.key, key))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Increment the request count and update lastUsedAt for a key.
 */
export async function incrementRequestCount(keyId: number) {
  const db = await getDb();
  if (!db) return;

  await db
    .update(apiKeys)
    .set({
      requestCount: sql`${apiKeys.requestCount} + 1`,
      lastUsedAt: new Date(),
    })
    .where(eq(apiKeys.id, keyId));
}
