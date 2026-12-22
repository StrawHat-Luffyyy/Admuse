"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { ACTIONS } from "@/lib/actions";
import { ASPECT_RATIOS, type AspectRatio, type FillRatio, FILLS } from "@/lib/aspect";
import { requireWorkspace } from "@/lib/auth";
import { findUpload, signUpload } from "@/lib/cloudinary/uploads";
import { queueFill, queueUpscale, retryJob } from "@/lib/data/generations";
import { take } from "@/lib/data/rate-limits";
import { createChat, getUsage, saveHeadline, selectVariation, sendMessage } from "@/lib/data/studio";
import { deleteChat } from "@/lib/deletion";
import { allowanceOf } from "@/lib/entitlements";
import { parseHeadline } from "@/lib/headline";
import { noRoom, refusal } from "@/lib/limits";
import { runJobs } from "@/lib/jobs/run";
import { reasonOf } from "@/lib/log";
import type { Workspace } from "@/lib/workspace";

// Server actions are public endpoints: every one checks the user first, then
// validates every argument (bound ones too), then scopes by the open workspace.
// What a request may spend comes from the plan in the session.

import type { ActionState } from "@/lib/action-state";
import type { SignedUpload } from "@/lib/upload";

/** Browsers send a new line in a form as two characters, but the field counts it as one. */
const prompt = z
  .string()
  .transform((text) => text.replace(/\r\n?/g, "\n").trim())
  .pipe(z.string().min(1, "Describe the ad first.").max(500, "Keep it under 500 characters."));
const id = z.string().min(1).max(100);
/** Fewer ads than the plan makes, when it has no room for all of them. It can only lower the number. */
const fewer = z.coerce.number().int().min(1).max(4).optional();

function firstError(error: z.ZodError): ActionState {
  return { error: error.issues[0]?.message ?? "Something is wrong with that request." };
}

/** Every action that can start an ad asks this first, because even a refused one can use Cloudinary's hourly calls. Null: go on. */
async function tooFast({ userId }: Workspace): Promise<ActionState | null> {
  return (await take("prompts", userId)) ? null : { error: "That's a lot in one hour. Try again a little later." };
}

/** Where the browser may send one product photo: a new private place in the open workspace's folder. */
export async function signUploadAction(): Promise<SignedUpload | { error: string }> {
  const session = await requireWorkspace();
  try {
    // A photo is only good for making ads.
    const { left } = await getUsage(session.workspaceId, session.entitlements.generations);
    if (left === 0) return { error: noRoom(session).full };
    if (!(await take("uploads", session.userId))) return { error: "That's a lot of photos for one day. Try again tomorrow." };
    return signUpload(session.workspaceId);
  } catch {
    return { error: "Uploads aren't available right now." };
  }
}

const newChatInput = z.object({ prompt, uploadId: z.uuid("Add a product photo first."), images: fewer });

export async function createChatAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const workspace = await requireWorkspace();
  const parsed = newChatInput.safeParse({ prompt: formData.get("prompt"), uploadId: formData.get("uploadId"), images: formData.get("images") ?? undefined });
  if (!parsed.success) return firstError(parsed.error);
  const refused = await tooFast(workspace);
  if (refused) return refused;

  let photo;
  try {
    photo = await findUpload(workspace.workspaceId, parsed.data.uploadId);
  } catch {
    return { error: "Couldn't check your photo. Try again." };
  }
  // Not yours and not found look the same.
  if (!photo) return { error: "We couldn't find that photo. Add it again." };

  // One photo starts one chat, so its upload id also names this submit.
  const { variations } = workspace.entitlements;
  const images = Math.min(variations, parsed.data.images ?? variations);
  const saved = await createChat(workspace, { prompt: parsed.data.prompt, photo, submitId: parsed.data.uploadId, images, allowance: allowanceOf(workspace.entitlements) });
  if ("left" in saved) return refusal(workspace, saved, images);
  after(() => runJobs(workspace.workspaceId, saved.jobIds));
  refresh();
  redirect(`/studio/${saved.chatId}`);
}

const sendBase = { chatId: id, prompt, submitId: z.uuid(), images: fewer };
const sendInput = z.discriminatedUnion("action", [
  z.object({ ...sendBase, action: z.literal("generate") }),
  z.object({ ...sendBase, action: z.enum(["edit", "background", "remove"]), sourceId: z.uuid("Pick an ad to edit first.") }),
]);

export async function sendMessageAction(chatId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const workspace = await requireWorkspace();
  const parsed = sendInput.safeParse({
    chatId,
    prompt: formData.get("prompt"),
    submitId: formData.get("submitId"),
    action: formData.get("mode"),
    sourceId: formData.get("sourceId") ?? undefined,
    images: formData.get("images") ?? undefined,
  });
  if (!parsed.success) return firstError(parsed.error);
  const { chatId: toChat, ...input } = parsed.data;
  if (!ACTIONS[input.action].prompt(input.prompt, 0)) return { error: "Describe it in words, like \"the cup\"." };
  const refused = await tooFast(workspace);
  if (refused) return refused;

  const { variations } = workspace.entitlements;
  const images = input.action === "generate" ? Math.min(variations, input.images ?? variations) : 1;
  const saved = await sendMessage(workspace, toChat, { ...input, images, allowance: allowanceOf(workspace.entitlements) });
  if (saved === "missing") return { error: "That chat isn't available." };
  if (saved === "no-source") return { error: "That ad isn't available." };
  if (saved === "no-photo") return { error: "This sample chat has no photo of yours. Start a new chat with your own." };
  if ("left" in saved) return refusal(workspace, saved, images);
  after(() => runJobs(workspace.workspaceId, saved.jobIds));
  refresh();
  return {};
}

/** Makes one failed ad again, in its place. Pressing it twice starts one job. */
export async function retryAction(chatId: string, variationId: string): Promise<ActionState> {
  const session = await requireWorkspace();
  const { workspaceId, entitlements } = session;
  const parsed = z.object({ chatId: z.uuid(), variationId: z.uuid() }).safeParse({ chatId, variationId });
  if (!parsed.success) return { error: "That ad can't be tried again." };
  const refused = await tooFast(session);
  if (refused) return refused;

  const retried = await retryJob(workspaceId, parsed.data.chatId, parsed.data.variationId, allowanceOf(entitlements));
  if (retried === "missing") return { error: "That ad can't be tried again." };
  if (typeof retried === "object" && "left" in retried) return refusal(session, retried, 1);
  if (retried !== "already") after(() => runJobs(workspaceId, [retried.queued]));
  refresh();
  return {};
}

const adInput = z.object({ chatId: z.uuid(), variationId: z.uuid() });

/** Makes the 16:9 or 9:16 version of one ad with AI. Each ad gets one of each, so pressing it twice starts one job. */
export async function fillAction(chatId: string, variationId: string, ratio: FillRatio): Promise<ActionState> {
  const session = await requireWorkspace();
  const { workspaceId, entitlements } = session;
  const parsed = adInput.extend({ ratio: z.enum(Object.keys(FILLS) as FillRatio[]) }).safeParse({ chatId, variationId, ratio });
  if (!parsed.success) return { error: "That ad can't be extended." };
  const refused = await tooFast(session);
  if (refused) return refused;

  const fill = await queueFill(workspaceId, parsed.data.chatId, parsed.data.variationId, parsed.data.ratio, allowanceOf(entitlements));
  if (fill === "missing") return { error: "That ad can't be extended." };
  if (typeof fill === "object" && "left" in fill) return refusal(session, fill, 1);
  if (fill !== "already") after(() => runJobs(workspaceId, [fill.queued]));
  refresh();
  return {};
}

/** Makes the picture behind one size of an ad larger with AI. 1:1 and 4:5 share a picture. Each picture gets one. */
export async function upscaleAction(chatId: string, variationId: string, ratio: AspectRatio): Promise<ActionState> {
  const session = await requireWorkspace();
  const { workspaceId, entitlements } = session;
  const parsed = adInput.extend({ ratio: z.enum(ASPECT_RATIOS) }).safeParse({ chatId, variationId, ratio });
  if (!parsed.success) return { error: "That ad can't be upscaled." };
  const refused = await tooFast(session);
  if (refused) return refused;

  const plan = { ...allowanceOf(entitlements), hdDownload: entitlements.hdDownload };
  const upscale = await queueUpscale(workspaceId, parsed.data.chatId, parsed.data.variationId, parsed.data.ratio, plan);
  if (upscale === "not included") return { error: "Upscaling comes with a paid plan." };
  if (upscale === "missing") return { error: "That ad can't be upscaled." };
  if (typeof upscale === "object" && "left" in upscale) return refusal(session, upscale, 1);
  if (upscale !== "already") after(() => runJobs(workspaceId, [upscale.queued]));
  refresh();
  return {};
}

/** Puts a headline on one ad, or takes it off when the text is empty. */
export async function saveHeadlineAction(chatId: string, variationId: string, text: string): Promise<ActionState> {
  const { workspaceId } = await requireWorkspace();
  const parsed = adInput.extend({ text: z.string().max(500) }).safeParse({ chatId, variationId, text });
  if (!parsed.success) return { error: "That headline can't be saved." };
  const result = parseHeadline(parsed.data.text);
  if ("error" in result) return result;
  const saved = await saveHeadline(workspaceId, parsed.data.chatId, parsed.data.variationId, result.headline || null);
  if (!saved) return { error: "That ad isn't available." };
  refresh();
  return {};
}

export async function selectVariationAction(chatId: string, variationId: string): Promise<ActionState> {
  const { workspaceId } = await requireWorkspace();
  const parsed = z.object({ chatId: id, variationId: id }).safeParse({ chatId, variationId });
  if (!parsed.success) return firstError(parsed.error);

  const saved = await selectVariation(workspaceId, parsed.data.chatId, parsed.data.variationId);
  if (!saved) return { error: "That ad isn't available." };
  refresh();
  return {};
}

/** Deletes one chat and its images for good. isOpen: the user is looking at it, so they go to the studio. */
export async function deleteChatAction(chatId: string, isOpen: boolean): Promise<ActionState> {
  const session = await requireWorkspace();
  const parsed = z.object({ chatId: z.uuid(), isOpen: z.boolean() }).safeParse({ chatId, isOpen });
  if (!parsed.success) return { error: "That chat isn't available." };

  let deleted;
  try {
    deleted = await deleteChat(session, session.isAdmin, parsed.data.chatId);
  } catch (error) {
    console.error(`A chat wasn't deleted: ${reasonOf(error)}`);
    return { error: "That didn't go through. Try again." };
  }
  if (deleted === "busy") return { error: "An ad in this chat is still being made. Try again in a few minutes." };
  if (deleted === "not-allowed") return { error: "Only the person who started this chat or an admin can delete it." };
  // "missing" is what a second press finds, so the chat is gone either way.
  refresh();
  if (parsed.data.isOpen) redirect("/studio");
  return {};
}
