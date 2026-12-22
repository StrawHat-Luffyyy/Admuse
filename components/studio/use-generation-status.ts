import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { z } from "zod";
import type { Chat, Variation } from "@/lib/data/types";

const EVERY_MS = 2_000;
const TIMEOUT_MS = 10_000;
/** How many answers in a row may say the chat is missing before asking stops. */
const MAX_MISSES = 5;

const reply = z.object({ jobs: z.array(z.object({ id: z.string(), status: z.string() })) });

function isLive({ status }: Variation): boolean {
  return status === "queued" || status === "running";
}

function fingerprint(jobs: { id: string; status: string }[]): string {
  return jobs.map(({ id, status }) => `${id}:${status}`).sort().join();
}

/**
 * While a reply has unfinished ads, or an ad is being extended or upscaled, asks for the statuses
 * and refreshes the page when one changed. The server's render stays the only source of what is shown.
 *
 * Another tab may have put its own team in the shared session cookie, and then this
 * chat is a 404 from here. That says nothing about the chat, so a tab out of focus
 * keeps asking, and refreshes only once the cookie can see the chat again.
 */
export function useGenerationStatus(chat: Chat) {
  const router = useRouter();
  // A string, so the effect restarts only when a status really changed.
  const replies = chat.messages
    .filter((message) => message.variations.some(isLive))
    .map((message) => ({ path: `messages/${message.id}`, shown: fingerprint(message.variations) }));
  // Two sizes can wait for the same upscale, so each job is asked about once.
  const extras = new Map(
    chat.messages
      .flatMap((message) => message.variations.flatMap((variation) => Object.values(variation.sizes ?? {})))
      .flatMap((size) => {
        const job = size.status === "ready" ? size.upscale : size;
        return job && "jobId" in job ? [[job.jobId, { path: `jobs/${job.jobId}`, shown: fingerprint([{ id: job.jobId, status: job.status }]) }] as const] : [];
      }),
  );
  const live = JSON.stringify([...replies, ...extras.values()]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let misses = 0;

    async function poll(path: string, shown: string): Promise<"changed" | "same" | "missing"> {
      const response = await fetch(`/studio/${chat.id}/${path}`, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      if (response.status >= 500) return "same";
      // A 404, or the sign-in page after the session ended.
      const parsed = reply.safeParse(response.ok ? await response.json().catch(() => null) : null);
      if (!parsed.success) return "missing";
      return fingerprint(parsed.data.jobs) === shown ? "same" : "changed";
    }

    async function tick(waiting: { path: string; shown: string }[]) {
      // A request that failed on the way is asked again.
      const results = await Promise.all(waiting.map(({ path, shown }) => poll(path, shown).catch(() => "same" as const)));
      if (controller.signal.aborted) return;
      const missing = results.includes("missing");
      if (!missing && results.includes("changed")) router.refresh();
      // In focus the cookie is ours again within a moment, so a chat still missing is gone.
      misses = missing && document.hasFocus() ? misses + 1 : 0;
      // Keep asking even after a refresh: if it fails, the next change or tick refreshes again.
      if (misses < MAX_MISSES) timer = window.setTimeout(() => void tick(waiting), EVERY_MS);
    }

    const waiting = JSON.parse(live) as { path: string; shown: string }[];
    if (waiting.length > 0) timer = window.setTimeout(() => void tick(waiting), EVERY_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [chat.id, live, router]);
}
