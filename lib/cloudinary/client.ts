import "server-only";
import { v2 as cloudinary } from "cloudinary";

const TIMEOUT_MS = 10_000;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

/** Read on first use, so a build without the keys still works. */
export function credentials() {
  return {
    cloud_name: required("CLOUDINARY_CLOUD_NAME"),
    api_key: required("CLOUDINARY_API_KEY"),
    api_secret: required("CLOUDINARY_API_SECRET"),
  };
}

/** The SDK's own timeout option never aborts, so every call goes through this one. */
export async function withTimeout<T>(call: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Cloudinary didn't answer within ${ms} ms.`)), ms);
  });
  try {
    return await Promise.race([call, expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** The Admin API wraps its error in "error". The Upload API puts the code on top. */
export function isNotFound(error: unknown): boolean {
  const e = error as { http_code?: number; error?: { http_code?: number } } | null;
  return (e?.error?.http_code ?? e?.http_code) === 404;
}

export { cloudinary };
