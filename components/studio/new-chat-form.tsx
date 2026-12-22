"use client";

import { Crop, Plus, Sparkles } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { AdIdeas } from "@/components/studio/ad-ideas";
import { Composer } from "@/components/studio/composer";
import { isDesktop } from "@/components/studio/is-desktop";
import { FewerOrUpgrade, LimitNotice } from "@/components/studio/limit-notice";
import { MessageBubble } from "@/components/studio/message-bubble";
import { EDIT_MODES, MODES } from "@/components/studio/modes";
import { ProductUpload, uploadProblem, type UploadStatus } from "@/components/studio/product-upload";
import { StudioPill } from "@/components/studio/studio-pill";
import { uploadPhoto } from "@/components/studio/upload-photo";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { StudioLimits } from "@/lib/data/types";
import type { SignUpload } from "@/lib/upload";

type NewChatFormProps = {
  create: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  signUpload: SignUpload;
  limits: StudioLimits;
};

/** The empty studio: a product photo and a prompt start a chat. */
export function NewChatForm({ create, signUpload, limits }: NewChatFormProps) {
  const [state, action, pending] = useActionState(create, {});
  const [photo, setPhoto] = useState<{ url: string; file: File } | null>(null);
  const [upload, setUpload] = useState<{ status: UploadStatus; uploadId?: string } | null>(null);
  const uploading = useRef<AbortController>(null);
  const [photoError, setPhotoError] = useState<string>();
  const [prompt, setPrompt] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  // Free the previous preview when it is replaced or the page closes.
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  // Leaving the page cancels an upload that is still running.
  useEffect(() => () => uploading.current?.abort(), []);

  async function send(file: File) {
    uploading.current?.abort();
    const controller = new AbortController();
    uploading.current = controller;
    setPhotoError(undefined);
    setUpload({ status: "uploading" });
    try {
      const uploadId = await uploadPhoto(file, signUpload, controller.signal);
      // A newer photo replaced this one while it was on its way.
      if (!controller.signal.aborted) setUpload({ status: "ready", uploadId });
    } catch (error) {
      if (controller.signal.aborted) return;
      setUpload({ status: "failed" });
      setPhotoError(error instanceof Error ? error.message : "The upload didn't finish. Try again.");
    }
  }

  function pick(file: File) {
    const problem = uploadProblem(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setPhoto({ url: URL.createObjectURL(file), file });
    void send(file);
  }

  function pickIdea(brief: string) {
    setPrompt(brief);
    // Not on phones, where the keyboard would cover the page.
    if (isDesktop()) promptRef.current?.focus();
  }

  const uploaded = upload?.status === "ready";
  const ready = uploaded && prompt.trim().length > 0;

  if (limits.left === 0) {
    return (
      <>
        <StudioPill />
        <LimitNotice text={limits.full} canUpgrade={limits.canUpgrade} className="mt-6" />
      </>
    );
  }

  return (
    <>
      <StudioPill />

      <ol className="mt-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-4 lg:pr-2">
        <MessageBubble
          role="assistant"
          text={`Upload a product photo and describe the ad. I'll make ${limits.variations} variations.`}
        >
          <ProductUpload
            previewUrl={photo?.url ?? null}
            fileName={photo?.file.name}
            status={upload?.status}
            onRetry={photo ? () => void send(photo.file) : undefined}
            error={photoError}
            onPick={pick}
            inputRef={fileRef}
            onChoose={() => fileRef.current?.click()}
            className="max-w-lg"
          />
          <div className="mt-5">
            <AdIdeas prompt={prompt} onPick={pickIdea} disabled={pending} />
          </div>
        </MessageBubble>
      </ol>

      <form
        action={action}
        className="sticky bottom-0 -mx-3 grid shrink-0 gap-3 bg-cream px-3 pt-3 pb-3 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0"
      >
        {upload?.uploadId && <input type="hidden" name="uploadId" value={upload.uploadId} />}
        <Composer
          mode="generate"
          placeholder="Describe your ad…"
          onAttach={() => fileRef.current?.click()}
          inputRef={promptRef}
          prompt={prompt}
          onPromptChange={setPrompt}
          disabled={pending}
          canSend={ready}
          error={state.error}
        />
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0 [&>*]:shrink-0 [&>*]:px-4">
          <Button type="submit" variant="action" icon={Sparkles} loading={pending} disabled={!ready} className="shrink-0">
            Generate
          </Button>
          {EDIT_MODES.map((mode) => (
            <Button key={mode} variant="secondary" icon={MODES[mode].icon} disabled className="shrink-0">
              {MODES[mode].label}
            </Button>
          ))}
          <Button variant="secondary" icon={Crop} disabled className="shrink-0">
            Resize
          </Button>
          <Button variant="secondary" icon={Plus} disabled className="shrink-0">
            New chat
          </Button>
        </div>
        {state.limit && !pending && <FewerOrUpgrade {...state.limit} />}
        {!ready && (
          <p className="text-caption text-muted">
            {!photo ? "Add a product photo to start." : uploaded ? "Now describe the ad." : upload?.status === "failed" ? "Your photo didn't upload." : "Uploading your photo…"}
          </p>
        )}
      </form>
    </>
  );
}
