"use client";

import { Crop, Plus } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Composer } from "@/components/studio/composer";
import { FewerOrUpgrade, LimitNotice } from "@/components/studio/limit-notice";
import { MessageBubble } from "@/components/studio/message-bubble";
import { EDIT_MODES, MODES, versionName } from "@/components/studio/modes";
import { PreviewPanel } from "@/components/studio/preview-panel";
import { StudioPanel } from "@/components/studio/studio-panel";
import { StudioPill } from "@/components/studio/studio-pill";
import { useGenerationStatus } from "@/components/studio/use-generation-status";
import { VariationTile } from "@/components/studio/variation-tile";
import { Button, buttonVariants } from "@/components/ui/button";
import { ImageTile } from "@/components/ui/image-tile";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import type { FillRatio } from "@/lib/aspect";
import type { AspectRatio, Chat, Message, PillAction, StudioLimits } from "@/lib/data/types";

type ChatWorkspaceProps = {
  chat: Chat;
  /** Names by sender id. Only in a team's chat. */
  senders?: Record<string, string>;
  limits: StudioLimits;
  send: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  retry: (variationId: string) => Promise<ActionState>;
  select: (variationId: string) => Promise<ActionState>;
  /** Makes an ad's 16:9 or 9:16 version. */
  extend: (variationId: string, ratio: FillRatio) => Promise<ActionState>;
  /** Makes the picture behind one size of an ad larger. */
  upscale: (variationId: string, ratio: AspectRatio) => Promise<ActionState>;
  saveHeadline: (variationId: string, text: string) => Promise<ActionState>;
};

// Tiles keep one size: up to 3 across, 4 across when a reply has 4. Phones show 2, except for a reply with 3.
const STRIP_COLS = ["grid-cols-3", "grid-cols-2 sm:grid-cols-3", "grid-cols-2 sm:grid-cols-3", "grid-cols-3", "grid-cols-2 sm:grid-cols-4"];

function isDesktop() {
  return window.matchMedia("(min-width: 64rem)").matches;
}

/** The conversation and the preview of one chat. */
export function ChatWorkspace({ chat, senders, limits, send, retry, select, extend, upscale, saveHeadline }: ChatWorkspaceProps) {
  const [prompt, setPrompt] = useState("");
  // Names one submit, so sending the same text again after a lost answer can't make it twice.
  const submit = useRef<{ what: string; id: string }>(null);
  const [sendState, sendAction, sending] = useActionState(sendOnce, {});
  const [selectedId, setSelectedId] = useOptimistic(chat.selectedVariationId);
  const [busy, startTransition] = useTransition();
  const [otherError, setOtherError] = useState<string>();
  const [pickedMode, setPickedMode] = useState<PillAction>("generate");
  const [focusRequests, setFocusRequests] = useState(0);
  const [ratio, setRatio] = useState<AspectRatio>("4:5");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLInputElement>(null);

  const replies = chat.messages.filter((m) => m.variations.length > 0);
  const variations = replies.flatMap((m) => m.variations);
  const selected = variations.find((v) => v.id === selectedId && v.status === "succeeded") ?? null;
  const currentReply = selected ? replies.find((m) => m.variations.includes(selected)) : replies.at(-1);
  const current = selected ?? currentReply?.variations[0] ?? null;

  const rootId = selected?.version?.rootId;
  const versions = variations
    .filter((v) => v.version && v.version.rootId === rootId)
    .sort((a, b) => a.version!.number - b.version!.number);

  // Sample images aren't in Cloudinary, so nothing can be made from them.
  const ownAd = selected !== null && !chat.product.sample;
  const hasRoom = limits.left > 0;
  const canEdit = ownAd && hasRoom;
  const mode = canEdit ? pickedMode : "generate";

  useGenerationStatus(chat);

  // Runs after the sheet's own effect, which hands focus back when it closes.
  useEffect(() => {
    if (focusRequests > 0) promptRef.current?.focus();
  }, [focusRequests]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages.length]);

  async function sendOnce(previous: ActionState, formData: FormData): Promise<ActionState> {
    const text = String(formData.get("prompt"));
    const sourceId = mode === "generate" ? "" : (selected?.id ?? "");
    const what = JSON.stringify([mode, sourceId, text]);
    if (submit.current?.what !== what) submit.current = { what, id: crypto.randomUUID() };
    formData.set("mode", mode);
    if (sourceId) formData.set("sourceId", sourceId);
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

  function pickMode(next: PillAction) {
    setPickedMode(next);
    setFocusRequests((n) => n + 1);
  }

  /** "Background · from version 2", on the messages that asked for an edit. */
  function noteFor(message: Message): string | undefined {
    if (!message.action || message.action === "generate") return undefined;
    const source = variations.find((v) => v.id === message.sourceId)?.version;
    return source ? `${MODES[message.action].label} · from ${versionName(source.number)}` : MODES[message.action].label;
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
  const canRetry = !chat.product.sample && !busy && hasRoom;

  const preview = (
    <PreviewPanel
      current={current}
      siblings={currentReply?.variations ?? []}
      versions={versions}
      selectedId={selected?.id ?? null}
      onSelect={(id) => choose(id, false)}
      onRetry={current && canRetry ? () => again(current.id) : undefined}
      onEdit={
        canEdit
          ? () => {
              setSheetOpen(false);
              pickMode("edit");
            }
          : undefined
      }
      onExtend={ownAd ? (fill) => extend(selected.id, fill) : undefined}
      onUpscale={ownAd && limits.canUpscale ? () => upscale(selected.id, ratio) : undefined}
      canUpgrade={limits.canUpgrade}
      onHeadline={ownAd ? (text) => saveHeadline(selected.id, text) : undefined}
      ratio={ratio}
      onRatioChange={setRatio}
      resizeOpen={resizeOpen}
      onResizeToggle={() => setResizeOpen((open) => !open)}
    />
  );

  return (
    <>
      <StudioPanel aria-label="Conversation" flushBelowLg>
        <StudioPill />

        <ol className="mt-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-4 lg:pr-2">
          {chat.messages.map((message, i) => {
            return (
              <MessageBubble
                key={message.id}
                role={message.role}
                text={message.text}
                createdAt={message.createdAt}
                sender={message.senderId && senders?.[message.senderId]}
                note={noteFor(message)}
              >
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
                        name={variation.version && variation.version.number > 1 ? `Version ${variation.version.number}` : undefined}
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
          {/* The margin clears the prompt bar, which covers the end of the chat on phones. */}
          <div ref={endRef} className="scroll-mb-48 lg:scroll-mb-0" />
        </ol>

        {!hasRoom && (
          <div className="sticky bottom-0 -mx-3 shrink-0 bg-cream p-3 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0">
            <LimitNotice text={limits.full} canUpgrade={limits.canUpgrade} />
          </div>
        )}
        <form
          hidden={!hasRoom}
          action={sendAction}
          className="sticky bottom-0 -mx-3 grid shrink-0 gap-3 bg-cream px-3 pt-3 pb-3 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0"
        >
          {mode !== "generate" && selected?.image && (
            <div className="flex items-center gap-2 text-body-sm text-muted">
              <ImageTile src={selected.image.src} alt="" sizes="32px" className="size-8 shrink-0 rounded-sm" />
              {MODES[mode].doing} {versionName(selected.version?.number ?? 1)}
            </div>
          )}
          <Composer
            mode={mode}
            placeholder={MODES[mode].placeholder}
            inputRef={promptRef}
            prompt={prompt}
            onPromptChange={setPrompt}
            disabled={sending}
            canSend={prompt.trim().length > 0}
            error={sendState.error ?? otherError}
          />
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0 [&>*]:shrink-0 [&>*]:px-4">
            <Button type="submit" name="mode" value={mode} variant="action" icon={MODES[mode].icon} loading={sending} disabled={!prompt.trim()} className="min-w-36 shrink-0">
              {MODES[mode].submit}
            </Button>
            {EDIT_MODES.map((name) => (
              <Button
                key={name}
                variant="secondary"
                icon={MODES[name].icon}
                onClick={() => pickMode(mode === name ? "generate" : name)}
                aria-pressed={mode === name}
                disabled={!canEdit}
                className={cn("shrink-0", mode === name && "bg-subtle")}
              >
                {MODES[name].label}
              </Button>
            ))}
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
          {sendState.limit && !sending && <FewerOrUpgrade {...sendState.limit} />}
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
