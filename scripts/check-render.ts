// Proves every size and headline really renders, privately, under the right name.
//
//   npm run check:render
//   npm run check:render -- --out=<folder>   also saves the pictures, to look at
//
// Uploads one sample ad for a made-up user and deletes it afterwards. No AI, so
// no generations. Look at the pictures too: a word that doesn't fit is cut off
// without an error.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ASPECT_RATIOS, type AspectRatio } from "@/lib/aspect";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { fileNameOf, frameOf, renderAd } from "@/lib/cloudinary/render";
import { findUpload, signUpload } from "@/lib/cloudinary/uploads";
import { parseHeadline } from "@/lib/headline";
import { standardSize } from "@/lib/plans";
import { upscaledSize } from "@/lib/upscale";
import { openWorkspace } from "@/lib/workspace";

const { workspaceId } = openWorkspace({ userId: `user_check_${randomUUID().slice(0, 8)}` });
const out = process.argv.find((arg) => arg.startsWith("--out="))?.slice(6);
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** Width and height from a JPEG's frame header. */
function jpegSize(bytes: Buffer): string {
  for (let at = 2; at < bytes.length - 8; at += 2 + bytes.readUInt16BE(at + 2)) {
    const marker = bytes[at + 1]!;
    if (marker >= 0xc0 && marker <= 0xc2) return `${bytes.readUInt16BE(at + 7)}x${bytes.readUInt16BE(at + 5)}`;
  }
  return "unknown";
}

async function open(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(40_000) });
  return { status: response.status, error: response.headers.get("x-cld-error") ?? "", name: response.headers.get("content-disposition") ?? "", bytes: Buffer.from(await response.arrayBuffer()) };
}

/** The picture each size is cut from: the ad itself, or its fill. */
const MADE: Record<AspectRatio, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "4:5": { width: 1024, height: 1024 },
  "16:9": { width: 1820, height: 1024 },
  "9:16": { width: 1024, height: 1820 },
};

const HEADLINES: Record<string, string> = {
  short: "Morning in a cup",
  symbols: "Only $(price), 50% off a/b: \"now\" & #1 @home!",
  percent: "A%2Cb = 100%",
  accents: "Café “Señor” – très chic, €5",
  long: "The slow morning mug that keeps coffee warm until you are ready for the day, ok?",
  word: "Donaudampfschifffahrtsge",
  wide: "WWWWWWWWWWWWWWWWWWWWWWWW",
  cyrillic: "Доброе утро, Москва",
  "cyrillic-long": "Кофе, который остаётся горячим всё утро, пока вы не будете готовы начать день",
  chinese: "每天早晨的第一杯咖啡，温暖你",
  "japanese-long": "毎日のコーヒーをもっとおいしく 朝からゆっくり楽しむ時間",
  japanese: "朝のコーヒー、毎日",
};

function rules() {
  check("every test headline is allowed as typed", Object.values(HEADLINES).every((text) => "headline" in parseHeadline(text) && (parseHeadline(text) as { headline: string }).headline === text));
  const refused = ["Hi 🎉", "नमस्ते", "مرحبا", "a\\b", "<b>", "★ sale", "a\u202eb", "x".repeat(81), "x".repeat(25)];
  check("emoji, untested alphabets, odd symbols and long words are refused", refused.every((text) => "error" in parseHeadline(text)));
  check("spaces and new lines are tidied", JSON.stringify(parseHeadline("  a \n b  ")) === '{"headline":"a b"}' && JSON.stringify(parseHeadline("  ")) === '{"headline":""}');
  check("file names are readable", fileNameOf("Café & Mum's mug…", 2, 3, "4:5") === "cafe-mums-mug-ad-2-version-3-4x5" && fileNameOf("朝", 1, 1, "16:9") === "admuse-ad-1-16x9");
}

async function renders(source: { publicId: string; width: number; height: number }) {
  const save = async (name: string, bytes: Buffer) => out && writeFile(join(out, `${name}.jpg`), bytes);
  await Promise.all([
    ...ASPECT_RATIOS.map(async (ratio) => {
      const name = `check-${ratio.replace(":", "x")}`;
      const ad = renderAd(source, ratio, null, name);
      const [shown, saved] = await Promise.all([open(ad.src), open(ad.download)]);
      const size = jpegSize(saved.bytes);
      check(`${ratio} opens at its exact size`, shown.status === 200 && saved.status === 200 && size === `${ad.width}x${ad.height}`, `${size} ${saved.error}`);
      check(`${ratio} downloads under its name`, saved.name === `attachment; filename="${name}.jpg"`, saved.name);
      await save(name, saved.bytes);
    }),
    ...ASPECT_RATIOS.map(async (ratio) => {
      const ad = renderAd(source, ratio, HEADLINES.short!, "check", standardSize(ratio));
      const saved = await open(ad.download);
      const size = jpegSize(saved.bytes);
      const longest = Math.max(...size.split("x").map(Number));
      // The preview asks for the same size, or it could be saved instead of the download.
      const shown = ad.src.includes(`h_${ad.height},w_${ad.width}/`);
      check(`${ratio} without HD stops at ${standardSize(ratio)} px, on screen too`, size === `${ad.width}x${ad.height}` && longest <= standardSize(ratio) && shown, `${size} ${saved.error}`);
      await save(`standard-${ratio.replace(":", "x")}`, saved.bytes);
    }),
    // The size of a stored upscale. Cloudinary enlarges the test photo first, without AI.
    ...ASPECT_RATIOS.map(async (ratio) => {
      const big = renderAd({ ...source, ...upscaledSize(MADE[ratio]) }, ratio, HEADLINES.short!, "check");
      const [shown, saved] = await Promise.all([open(big.src), open(big.download)]);
      const size = jpegSize(saved.bytes);
      const wanted = { "1:1": "4096x4096", "4:5": "3277x4096", "16:9": "3840x2160", "9:16": "2160x3840" }[ratio];
      check(`${ratio} downloads at ${wanted} with a headline once upscaled`, saved.status === 200 && size === wanted, `${size} ${saved.error}`);
      check(`${ratio} is shrunk for the screen after its headline is drawn`, shown.status === 200 && /fl_layer_apply[^/]*\/c_limit,h_1600,w_1600\//.test(big.src) && !big.download.includes("c_limit"), `${shown.status} ${shown.error}`);
      await save(`upscaled-${ratio.replace(":", "x")}`, saved.bytes);
    }),
    ...Object.entries(HEADLINES).flatMap(([name, text]) =>
      (["4:5", "16:9", "9:16"] as const).map(async (ratio) => {
        const [plain, drawn] = await Promise.all([open(renderAd(source, ratio, null, "check").download), open(renderAd(source, ratio, text, "check").download)]);
        check(`headline "${name}" is drawn at ${ratio}`, drawn.status === 200 && !drawn.bytes.equals(plain.bytes), `${drawn.status} ${drawn.error}`);
        await save(`${name}-${ratio.replace(":", "x")}`, drawn.bytes);
      }),
    ),
  ]);

  const { src, width } = renderAd(source, "4:5", "Morning in a cup", "check");
  const changed = { headline: src.replace("Morning", "Evening"), size: src.replace(`w_${width}/`, `w_${width - 1}/`), "missing signature": src.replace(/s--[^/]+--\//, "") };
  for (const [what, url] of Object.entries(changed)) {
    const { status } = await open(url);
    check(`a URL with a changed ${what} is refused`, url !== src && (status === 401 || status === 404), `${status}`);
  }
}

async function main() {
  rules();
  check("a paid 16:9 download keeps every pixel of its picture", renderAd({ publicId: "x", width: 1820, height: 1024 }, "16:9", null, "x").download.includes("h_1024,w_1820/"));
  check("a paid 9:16 download does too", renderAd({ publicId: "x", ...MADE["9:16"] }, "9:16", null, "x").download.includes("h_1820,w_1024/"));
  const free = renderAd({ publicId: "x", ...MADE["9:16"] }, "9:16", null, "x", standardSize("9:16"));
  check("a Free 9:16 is 540x960", free.width === 540 && free.height === 960, `${free.width}x${free.height}`);
  const tops = [standardSize("9:16"), Infinity].map((longest) => {
    const ad = renderAd({ publicId: "x", ...MADE["9:16"] }, "9:16", HEADLINES.long!, "x", longest);
    return Number(/fl_layer_apply,g_north,y_(\d+)/.exec(ad.download)?.[1]) / ad.height;
  });
  check("a 9:16 headline starts at least 14% from the top", tops.every((top) => top >= 0.14), tops.map((top) => top.toFixed(3)).join());
  check("a wide image is cut, never enlarged", JSON.stringify(frameOf({ width: 1820, height: 1024 }, "4:5")) === '{"width":819,"height":1024}');
  const photo = signUpload(workspaceId);
  try {
    const body = new FormData();
    for (const [key, value] of Object.entries(photo.fields)) body.set(key, value);
    body.set("file", new Blob([await readFile("public/sample/coffee-ad.webp")]), "photo");
    const uploaded = await fetch(photo.url, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
    const source = await findUpload(workspaceId, photo.uploadId);
    check("the test ad is uploaded privately", uploaded.ok && source !== null, source ? `${source.width}x${source.height}` : `${uploaded.status}`);
    if (source) await renders(source);
  } finally {
    await withTimeout(cloudinary.uploader.destroy(photo.fields.public_id!, { ...credentials(), type: "authenticated", resource_type: "image", invalidate: true }));
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Cloudinary's errors carry the request options, so print the message only.
  const message = error instanceof Error ? error.message : (error as { error?: { message?: string } })?.error?.message;
  console.error(message ?? "The check stopped on an unknown error.");
  process.exitCode = 1;
});
