"use client";

import { Crop, Pencil, Plus, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Composer } from "@/components/studio/composer";
import { MessageBubble } from "@/components/studio/message-bubble";
import { PreviewPanel } from "@/components/studio/preview-panel";
import { StudioPanel } from "@/components/studio/studio-panel";
import { useGenerationStatus } from "@/components/studio/use-generation-status";
import { VariationTile } from "@/components/studio/variation-tile";
import { Button, buttonVariants } from "@/components/ui/button";
import { ImageTile } from "@/components/ui/image-tile";
import { Pill } from "@/components/ui/pill";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import type { AspectRatio, Chat } from "@/lib/data/types";

type ChatWorkspaceProps = {
  chat: Chat;
  send: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  retry: (variationId: string) => Promise<ActionState>;
  select: (variationId: string) => Promise<ActionState>;
};

// Tiles keep one size: up to 3 across, 4 across when a reply has 4. Phones show 2, except for a reply with 3.
const STRIP_COLS = ["grid-cols-3", "grid-cols-2 sm:grid-cols-3", "grid-cols-2 sm:grid-cols-3", "grid-cols-3", "grid-cols-2 sm:grid-cols-4"];

function isDesktop() {
  return window.matchMedia("(min-width: 64rem)").matches;
}

/** The conversation and the preview of one chat. */
export function ChatWorkspace({ chat, send, retry, select }: ChatWorkspaceProps) {
  const [prompt, setPrompt] = useState("");
  // Names one submit, so sending the same text again after a lost answer can't make it twice.
  const submit = useRef<{ text: string; id: string }>(null);
  const [sendState, sendAction, sending] = useActionState(sendOnce, {});
  const [selectedId, setSelectedId] = useOptimistic(chat.selectedVariationId);
  const [busy, startTransition] = useTransition();
  const [otherError, setOtherError] = useState<string>();
  const [ratio, setRatio] = useState<AspectRatio>("4:5");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const replies = chat.messages.filter((m) => m.variations.length > 0);
  const variations = replies.flatMap((m) => m.variations);
  const selected = variations.find((v) => v.id === selectedId && v.status === "succeeded") ?? null;
  const currentReply = selected ? replies.find((m) => m.variations.includes(selected)) : replies.at(-1);
  const current = selected ?? currentReply?.variations[0] ?? null;

  useGenerationStatus(chat);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages.length]);

  async function sendOnce(previous: ActionState, formData: FormData): Promise<ActionState> {
    const text = String(formData.get("prompt"));
    if (submit.current?.text !== text) submit.current = { text, id: crypto.randomUUID() };
    formData.set("submitId", submit.current.id);
    setOtherError(undefined);
    try {
      const result = await send(previous, formData);
      if (!result.error) {
        submit.current = null;
        setPrompt("");
      }
      return result;
    } catch (error) {
      unstable_rethrow(error);
      return { error: "That didn't go through. Try again." };
    }
  }

  function choose(id: string, openSheet: boolean) {
    setOtherError(undefined);
    if (openSheet && !isDesktop()) setSheetOpen(true);
    if (id === selectedId) return;
    startTransition(async () => {
      setSelectedId(id);
      const result = await select(id);
      if (result.error) setOtherError(result.error);
    });
  }

  function again(variationId: string) {
    setOtherError(undefined);
    startTransition(async () => {
      const result = await retry(variationId);
      if (result.error) setOtherError(result.error);
    });
  }

  function toggleResize() {
    if (!isDesktop()) {
      setResizeOpen(true);
      setSheetOpen(true);
      return;
    }
    setResizeOpen((open) => !open);
  }

  // A sample photo isn't in Cloudinary, so its ads can't be made again.
  const canRetry = !chat.product.sample && !busy;

  const preview = (
    <PreviewPanel
      current={current}
      siblings={currentReply?.variations ?? []}
      selectedId={selected?.id ?? null}
      onSelect={(id) => choose(id, false)}
      onRetry={current && canRetry ? () => again(current.id) : undefined}
      ratio={ratio}
      onRatioChange={setRatio}
      resizeOpen={resizeOpen}
      onResizeToggle={() => setResizeOpen((open) => !open)}
    />
  );

  return (
    <>
      <StudioPanel aria-label="Conversation" flushBelowLg>
        <Pill tone="subtle" icon={Zap} className="self-start [&_svg]:fill-teal [&_svg]:text-teal">
          AI product ad generator
        </Pill>

        <ol className="mt-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-4 lg:pr-2">
          {chat.messages.map((message, i) => {
            return (
              <MessageBubble key={message.id} role={message.role} text={message.text} createdAt={message.createdAt}>
                {i === 0 && !chat.product.sample && (
                  <ImageTile src={chat.product.src} alt={chat.product.alt} priority className="size-40" />
                )}
                {message.variations.length > 0 && (
                  <div
                    role="group"
                    aria-label="Variations"
                    className={cn("grid max-w-lg gap-3", STRIP_COLS[Math.min(message.variations.length, 4)])}
                  >
                    {message.variations.map((variation, n) => (
                      <VariationTile
                        key={variation.id}
                        variation={variation}
                        index={n + 1}
                        selected={variation.id === selected?.id}
                        onSelect={() => choose(variation.id, true)}
                        onRetry={canRetry ? () => again(variation.id) : undefined}
                        className="aspect-square"
                      />
                    ))}
                  </div>
                )}
              </MessageBubble>
            );
          })}
          <div ref={endRef} />
        </ol>

        <form
          action={sendAction}
          className="sticky bottom-0 -mx-3 grid shrink-0 gap-3 bg-cream px-3 pt-3 pb-3 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0"
        >
          <Composer
            mode="generate"
            placeholder="Describe another ad…"
            prompt={prompt}
            onPromptChange={setPrompt}
            disabled={sending}
            canSend={prompt.trim().length > 0}
            error={sendState.error ?? otherError}
          />
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0 [&>*]:shrink-0 [&>*]:px-4">
            <Button type="submit" name="mode" value="generate" variant="action" icon={Sparkles} loading={sending} disabled={!prompt.trim()} className="shrink-0">
              Generate
            </Button>
            <Button variant="secondary" icon={Pencil} disabled className="shrink-0">
              Edit
            </Button>
            <Button
              variant="secondary"
              icon={Crop}
              onClick={toggleResize}
              aria-pressed={resizeOpen}
              disabled={!selected}
              className={cn("shrink-0", resizeOpen && "lg:bg-subtle")}
            >
              Resize
            </Button>
            <Link href="/studio" className={cn(buttonVariants({ variant: "secondary" }), "shrink-0")}>
              <Plus aria-hidden />
              New chat
            </Link>
          </div>
          {busy && <span className="sr-only" role="status">Saving…</span>}
        </form>
      </StudioPanel>

      <StudioPanel aria-label="Preview" className="max-lg:hidden">
        {preview}
      </StudioPanel>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Preview" side="full" className="lg:hidden">
        <div className="flex min-h-full flex-col px-4 pb-6">{preview}</div>
      </Sheet>
    </>
  );
}
