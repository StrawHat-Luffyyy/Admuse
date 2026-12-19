"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { ACTIONS } from "@/lib/actions";
import { requireUserId } from "@/lib/auth";
import { findUpload, signUpload } from "@/lib/cloudinary/uploads";
import { retryJob } from "@/lib/data/generations";
import { createChat, selectVariation, sendMessage } from "@/lib/data/studio";
import { runJobs } from "@/lib/jobs/run";

// Server actions are public endpoints: every one checks the user first, then
// validates every argument (bound ones too), then scopes by userId.

import type { ActionState } from "@/lib/action-state";
import type { SignedUpload } from "@/lib/upload";

const prompt = z.string().trim().min(1, "Describe the ad first.").max(500, "Keep it under 500 characters.");
const id = z.string().min(1).max(100);

function firstError(error: z.ZodError): ActionState {
  return { error: error.issues[0]?.message ?? "Something is wrong with that request." };
}

/** Where the browser may send one product photo: a new private place in the caller's folder. */
export async function signUploadAction(): Promise<SignedUpload | Required<ActionState>> {
  const userId = await requireUserId();
  try {
    return signUpload(userId);
  } catch {
    return { error: "Uploads aren't available right now." };
  }
}

const newChatInput = z.object({ prompt, uploadId: z.uuid("Add a product photo first.") });

export async function createChatAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  const parsed = newChatInput.safeParse({ prompt: formData.get("prompt"), uploadId: formData.get("uploadId") });
  if (!parsed.success) return firstError(parsed.error);

  let photo;
  try {
    photo = await findUpload(userId, parsed.data.uploadId);
  } catch {
    return { error: "Couldn't check your photo. Try again." };
  }
  // Not yours and not found look the same.
  if (!photo) return { error: "We couldn't find that photo. Add it again." };

  // One photo starts one chat, so its upload id also names this submit.
  const { chatId, jobIds } = await createChat(userId, { prompt: parsed.data.prompt, photo, submitId: parsed.data.uploadId });
  after(() => runJobs(userId, jobIds));
  refresh();
  redirect(`/studio/${chatId}`);
}

const sendBase = { chatId: id, prompt, submitId: z.uuid() };
const sendInput = z.discriminatedUnion("action", [
  z.object({ ...sendBase, action: z.literal("generate") }),
  z.object({ ...sendBase, action: z.enum(["edit", "background", "remove"]), sourceId: z.uuid("Pick an ad to edit first.") }),
]);

export async function sendMessageAction(chatId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  const parsed = sendInput.safeParse({
    chatId,
    prompt: formData.get("prompt"),
    submitId: formData.get("submitId"),
    action: formData.get("mode"),
    sourceId: formData.get("sourceId") ?? undefined,
  });
  if (!parsed.success) return firstError(parsed.error);
  const { chatId: toChat, ...input } = parsed.data;
  if (!ACTIONS[input.action].prompt(input.prompt, 0)) return { error: "Describe it in words, like \"the cup\"." };

  const saved = await sendMessage(userId, toChat, input);
  if (saved === "missing") return { error: "That chat isn't available." };
  if (saved === "no-source") return { error: "That ad isn't available." };
  if (saved === "no-photo") return { error: "This sample chat has no photo of yours. Start a new chat with your own." };
  after(() => runJobs(userId, saved.jobIds));
  refresh();
  return {};
}

/** Makes one failed ad again, in its place. Pressing it twice starts one job. */
export async function retryAction(chatId: string, variationId: string): Promise<ActionState> {
  const userId = await requireUserId();
  const parsed = z.object({ chatId: z.uuid(), variationId: z.uuid() }).safeParse({ chatId, variationId });
  if (!parsed.success) return { error: "That ad can't be tried again." };

  const retried = await retryJob(userId, parsed.data.chatId, parsed.data.variationId);
  if (retried === "missing") return { error: "That ad can't be tried again." };
  if (retried !== "already") after(() => runJobs(userId, [retried.queued]));
  refresh();
  return {};
}

export async function selectVariationAction(chatId: string, variationId: string): Promise<ActionState> {
  const userId = await requireUserId();
  const parsed = z.object({ chatId: id, variationId: id }).safeParse({ chatId, variationId });
  if (!parsed.success) return firstError(parsed.error);

  const saved = await selectVariation(userId, parsed.data.chatId, parsed.data.variationId);
  if (!saved) return { error: "That ad isn't available." };
  refresh();
  return {};
}
