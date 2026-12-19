// Makes ONE real ad through Cloudinary, proves it ends up private, then deletes
// the files it made. It spends Image Generation credits, so it needs --yes.
//
//   npm run check:provider -- --yes

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { signedImageUrl } from "@/lib/cloudinary/delivery";
import { checkGeneration, claimResult, GenerationRefused, resultPublicId, startGeneration } from "@/lib/cloudinary/generate";
import { imageModel } from "@/lib/cloudinary/image-models";
import { signUpload } from "@/lib/cloudinary/uploads";
import { adPrompt } from "@/lib/ad-prompt";

const userId = `user_check_${randomUUID().slice(0, 8)}`;
const generationId = randomUUID();
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function creditsUsed(): Promise<number | undefined> {
  const usage = (await withTimeout(cloudinary.api.usage(credentials()))) as { image_generation?: { usage: number; limit: number } };
  return usage.image_generation?.usage;
}

async function statusOf(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  await response.arrayBuffer();
  return response.status;
}

async function main() {
  if (!process.argv.includes("--yes")) {
    console.log(`This makes one real image with ${imageModel()} and spends Cloudinary credits.\nRun it with: npm run check:provider -- --yes`);
    return;
  }
  const photo = signUpload(userId);
  const productPublicId = photo.fields.public_id!;
  // Once a start may have happened, its result must not be deleted before it lands.
  try {
    const body = new FormData();
    for (const [key, value] of Object.entries(photo.fields)) body.set(key, value);
    body.set("file", new Blob([await readFile("public/sample/coffee-product.webp")]), "photo");
    const uploaded = await fetch(photo.url, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
    check("the test photo is uploaded privately", uploaded.ok, `${uploaded.status}`);

    const refused = await startGeneration({ generationId: randomUUID(), productPublicId: `${productPublicId}-missing`, prompt: "x" }).catch((e: unknown) => e);
    check("a missing photo is refused before anything starts", refused instanceof GenerationRefused);

    const before = await creditsUsed();
    const began = Date.now();
    const taskId = await startGeneration({ generationId, productPublicId, prompt: adPrompt("Morning light on a wooden table, warm and calm.", 0) });
    console.log(`Started with ${imageModel()}.`);

    let state = await checkGeneration(taskId);
    while (state === "running" && Date.now() - began < 180_000) {
      await sleep(2_000);
      state = await checkGeneration(taskId);
    }
    const seconds = Math.round((Date.now() - began) / 1000);
    check("the task completes", state === "completed", `${state} after ${seconds} s`);

    const { cloud_name } = credentials();
    const image = await claimResult(userId, generationId);
    check("the result is private, with a size and format", image !== null, image ? `${image.width}x${image.height} ${image.format}` : "none");
    const again = await claimResult(userId, generationId);
    check("claiming it again returns the same image", again?.publicId === image?.publicId);

    const base = `https://res.cloudinary.com/${cloud_name}/image`;
    const signed = await fetch(signedImageUrl(resultPublicId(generationId), 800), { signal: AbortSignal.timeout(30_000) });
    const pixels = Buffer.from(await signed.arrayBuffer());
    check("the signed URL opens", signed.status === 200, `${signed.status}`);
    const out = process.argv.find((arg) => arg.startsWith("--out="))?.slice(6);
    if (out) await (await import("node:fs/promises")).writeFile(out, pixels);
    for (const type of ["upload", "authenticated"]) {
      const status = await statusOf(`${base}/${type}/${resultPublicId(generationId)}.jpg`);
      check(`the unsigned ${type} URL is refused`, status === 401 || status === 404, `${status}`);
    }
    console.log(`Image Generation credits used this month: ${before} before, ${await creditsUsed()} after (may lag).`);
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
