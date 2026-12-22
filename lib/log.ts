// What may be logged about an error. Cloudinary's errors carry the request options, and
// its messages can repeat a signed URL, which opens a private image for good. So every
// log line takes its reason from here, and never prints the error itself.

const MAX_LENGTH = 300;

/** An error's message, without URLs. Also takes a JSON answer that holds an error. */
export function reasonOf(error: unknown): string {
  // Cloudinary rejects with plain objects: the Upload API puts the message on top, the Admin API under "error".
  const { message, error: inner } = (error ?? {}) as { message?: unknown; error?: { message?: unknown } | null };
  const reason = [message, inner?.message].find((text) => typeof text === "string" && text !== "") as string | undefined;
  // Cut last, or half a URL could stay behind.
  return (reason ?? "unknown error").replace(/https?(:|%3A)\S+/gi, "(url)").slice(0, MAX_LENGTH);
}
