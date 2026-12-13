import "server-only";
import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

/**
 * File storage for uploaded images and rendered videos.
 * - Production: Vercel Blob (set BLOB_READ_WRITE_TOKEN).
 * - Local / self-hosted: files under UPLOAD_DIR (default ./.data/uploads), served by /api/files/[name].
 */
export const UPLOAD_DIR = path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? ".data/uploads");

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/mp4": "mp4",
};

export async function saveFile(data: Buffer | ArrayBuffer, contentType: string, prefix: string) {
  const ext = EXT[contentType];
  if (!ext) throw new Error(`Unsupported file type: ${contentType}`);
  const name = `${prefix}-${randomUUID()}.${ext}`;
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`iffyverse/${name}`, buf, { access: "public", contentType, addRandomSuffix: false });
    return blob.url;
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, name), buf);
  return `/api/files/${name}`;
}

/** Reads a stored file back (for sending a stored image to PAN 2 or Claude). */
export async function readStoredFile(url: string): Promise<{ data: Buffer; contentType: string }> {
  if (url.startsWith("/api/files/")) {
    const { readFile } = await import("fs/promises");
    const name = path.basename(url);
    const ext = name.split(".").pop()!;
    const contentType = Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    return { data: await readFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, name)), contentType };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read ${url}`);
  return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
}
