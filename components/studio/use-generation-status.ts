import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { z } from "zod";
import type { Chat, Variation } from "@/lib/data/types";

const EVERY_MS = 2_000;
const TIMEOUT_MS = 10_000;

const reply = z.object({ jobs: z.array(z.object({ id: z.string(), status: z.string() })) });

function isLive({ status }: Variation): boolean {
  return status === "queued" || status === "running";
}

function fingerprint(jobs: { id: string; status: string }[]): string {
  return jobs.map(({ id, status }) => `${id}:${status}`).sort().join();
}

/**
 * While a reply has unfinished ads, asks for its statuses and refreshes the page
 * when one changed. The server's render stays the only source of what is shown.
 */
export function useGenerationStatus(chat: Chat) {
  const router = useRouter();
  // A string, so the effect restarts only when a status really changed.
  const live = JSON.stringify(
    chat.messages
      .filter((message) => message.variations.some(isLive))
      .map((message) => ({ messageId: message.id, shown: fingerprint(message.variations) })),
  );

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    async function poll(messageId: string, shown: string): Promise<"changed" | "same" | "gone"> {
      const response = await fetch(`/studio/${chat.id}/messages/${messageId}`, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      if (response.status >= 500) return "same";
      // A 404, or the sign-in page after the session ended.
      const parsed = reply.safeParse(response.ok ? await response.json().catch(() => null) : null);
      if (!parsed.success) return "gone";
      return fingerprint(parsed.data.jobs) === shown ? "same" : "changed";
    }

    async function tick(waiting: { messageId: string; shown: string }[]) {
      // A request that failed on the way is asked again.
      const results = await Promise.all(waiting.map(({ messageId, shown }) => poll(messageId, shown).catch(() => "same" as const)));
      if (controller.signal.aborted) return;
      if (results.includes("changed")) router.refresh();
      // Keep asking even after a refresh: if it fails, the next change or tick refreshes again.
      const next = waiting.filter((_, i) => results[i] !== "gone");
      if (next.length > 0) timer = window.setTimeout(() => void tick(next), EVERY_MS);
    }

    const waiting = JSON.parse(live) as { messageId: string; shown: string }[];
    if (waiting.length > 0) timer = window.setTimeout(() => void tick(waiting), EVERY_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [chat.id, live, router]);
}
