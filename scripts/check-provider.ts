// Makes ONE real image through Cloudinary, proves it ends up private, then
// deletes the files it made. It spends credits, so it needs --yes.
//
//   npm run check:provider -- --yes
//   npm run check:provider -- --yes --action=remove --text="the cup"
//   npm run check:provider -- --yes --action=background --text="a sunny beach"
//   npm run check:provider -- --yes --action=fill            (16:9)
//   npm run check:provider -- --yes --action=fill_tall       (9:16)
//   npm run check:provider -- --yes --action=upscale
//
// --photo=<file> picks the picture to start from, --out=<file> saves the result.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { signedImageUrl } from "@/lib/cloudinary/delivery";
import { checkGeneration, claimResult, GenerationRefused, resultPublicId, startGeneration } from "@/lib/cloudinary/generate";
import { FILLS } from "@/lib/aspect";
import { imageModel } from "@/lib/cloudinary/image-models";
import { runEffect, runFill, runUpscale, type EffectName } from "@/lib/cloudinary/effects";
import { signUpload } from "@/lib/cloudinary/uploads";
import { openWorkspace } from "@/lib/workspace";
import { adPrompt } from "@/lib/ad-prompt";
import { upscaledSize } from "@/lib/upscale";

const { workspaceId } = openWorkspace({ userId: `user_check_${randomUUID().slice(0, 8)}` });
const generationId = randomUUID();
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

function argument(name: string): string | undefined {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

const action = (argument("action") ?? "generate") as "generate" | "fill" | "fill_tall" | "upscale" | EffectName;
const fillRatio = action === FILLS["16:9"] ? "16:9" : action === FILLS["9:16"] ? "9:16" : null;

/** Effects bill as transformations, models as Image Generation credits. */
async function creditsUsed(): Promise<string> {
  const usage = (await withTimeout(cloudinary.api.usage(credentials()))) as {
    image_generation?: { usage: number };
    transformations?: { usage: number };
  };
  return `${usage.image_generation?.usage} image credits and ${usage.transformations?.usage} transformations`;
}

/** Makes one ad with the image model. Returns how it ended. */
async function generate(productPublicId: string): Promise<string> {
  const refused = await startGeneration({ generationId: randomUUID(), references: [{ publicId: `${productPublicId}-missing` }], prompt: "x" }).catch((e: unknown) => e);
  check("a missing photo is refused before anything starts", refused instanceof GenerationRefused);
  const began = Date.now();
  const taskId = await startGeneration({ generationId, references: [{ publicId: productPublicId }], prompt: adPrompt("Morning light on a wooden table, warm and calm.", 0) });
  let state = await checkGeneration(taskId);
  while (state === "running" && Date.now() - began < 180_000) {
    await sleep(2_000);
    state = await checkGeneration(taskId);
  }
  return state;
}

async function effect(name: EffectName, sourcePublicId: string): Promise<string> {
  const text = argument("text") ?? (name === "remove" ? "the cup" : "a sunny beach");
  const hostile = await runEffect({ workspaceId, generationId: randomUUID(), sourcePublicId, effect: name, text: "x/l_secret" }).catch((e: unknown) => e);
  check("text with commands in it is refused before anything starts", hostile instanceof GenerationRefused);
  await runEffect({ workspaceId, generationId, sourcePublicId, effect: name, text });
  return "completed";
}

async function make(sourcePublicId: string, size: { width: number; height: number }): Promise<string> {
  if (action === "generate") return generate(sourcePublicId);
  if (action === "upscale") await runUpscale({ workspaceId, generationId, sourcePublicId, ...size });
  else if (action === "fill" || action === "fill_tall") await runFill({ workspaceId, generationId, sourcePublicId, ratio: fillRatio!, ...size });
  else return effect(action, sourcePublicId);
  return "completed";
}

async function statusOf(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  await response.arrayBuffer();
  return response.status;
}

async function main() {
  if (!["generate", "background", "remove", "fill", "fill_tall", "upscale"].includes(action)) throw new Error("--action must be generate, background, remove, fill, fill_tall or upscale.");
  const engine = action === "generate" ? imageModel() : `the ${action} effect`;
  if (!process.argv.includes("--yes")) {
    console.log(`This makes one real image with ${engine} and spends Cloudinary credits.\nRun it with: npm run check:provider -- --yes`);
    return;
  }
  const photo = signUpload(workspaceId);
  const productPublicId = photo.fields.public_id!;
  // Once a start may have happened, its result must not be deleted before it lands.
  try {
    const body = new FormData();
    for (const [key, value] of Object.entries(photo.fields)) body.set(key, value);
    body.set("file", new Blob([await readFile(argument("photo") ?? "public/sample/coffee-product.webp")]), "photo");
    const uploaded = await fetch(photo.url, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
    check("the test photo is uploaded privately", uploaded.ok, `${uploaded.status}`);

    const before = await creditsUsed();
    const began = Date.now();
    console.log(`Starting with ${engine}.`);
    const size = z.object({ width: z.number(), height: z.number() }).parse(await uploaded.json());
    const state = await make(productPublicId, size);
    const seconds = Math.round((Date.now() - began) / 1000);
    check("the task completes", state === "completed", `${state} after ${seconds} s`);

    const { cloud_name } = credentials();
    const image = await claimResult(workspaceId, generationId);
    check("the result is private, with a size and format", image !== null, image ? `${image.width}x${image.height} ${image.format}` : "none");
    if (fillRatio) {
      const [across, down] = fillRatio.split(":").map(Number) as [number, number];
      check(`the fill is ${fillRatio}`, image !== null && Math.abs(image.width / image.height - across / down) < 0.01);
      check("the fill keeps the ad's own pixels", image !== null && (fillRatio === "16:9" ? image.height === size.height : image.width === size.width));
    }
    if (action === "upscale") {
      const wanted = upscaledSize(size);
      check("the upscale has the promised size", image?.width === wanted.width && image.height === wanted.height, `${size.width}x${size.height} to ${wanted.width}x${wanted.height}`);
      const { bytes } = z.object({ bytes: z.number() }).parse(await withTimeout(cloudinary.api.resource(resultPublicId(generationId), { ...credentials(), type: "authenticated" })));
      check("the stored file is under Cloudinary's 10 MB", bytes < 10_485_760, `${(bytes / 1_048_576).toFixed(1)} MB`);
    }
    const again = await claimResult(workspaceId, generationId);
    check("claiming it again returns the same image", again?.publicId === image?.publicId);

    const base = `https://res.cloudinary.com/${cloud_name}/image`;
    const signed = await fetch(signedImageUrl(resultPublicId(generationId), action === "upscale" ? 4096 : 1600), { signal: AbortSignal.timeout(30_000) });
    const pixels = Buffer.from(await signed.arrayBuffer());
    check("the signed URL opens", signed.status === 200, `${signed.status}`);
    const out = argument("out");
    if (out) await (await import("node:fs/promises")).writeFile(out, pixels);
    for (const type of ["upload", "authenticated"]) {
      const status = await statusOf(`${base}/${type}/${resultPublicId(generationId)}.jpg`);
      check(`the unsigned ${type} URL is refused`, status === 401 || status === 404, `${status}`);
    }
    console.log(`Used this month: ${before} before, ${await creditsUsed()} after (may lag).`);
  } finally {
    for (const [publicId, type] of [
      [productPublicId, "authenticated"],
      [resultPublicId(generationId), "authenticated"],
      [resultPublicId(generationId), "upload"],
    ] as const) {
      await withTimeout(cloudinary.uploader.destroy(publicId, { ...credentials(), type, resource_type: "image", invalidate: true }));
    }
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : (error as { error?: { message?: string } })?.error?.message;
  console.error(message ?? "The check stopped on an unknown error.");
  process.exitCode = 1;
});
