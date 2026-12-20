// Proves Cloudinary and our lookup refuse what they should.
//
//   npm run check:uploads
//
// Uses the real account with two made-up users and tiny images, and deletes
// exactly the files it made. No AI, so no generations.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { deflateSync, crc32 } from "node:zlib";
import { cloudinary, credentials, withTimeout } from "@/lib/cloudinary/client";
import { signedImageUrl } from "@/lib/cloudinary/delivery";
import { ownerOf } from "@/lib/cloudinary/owner";
import { findUpload, signUpload } from "@/lib/cloudinary/uploads";
import { openWorkspace } from "@/lib/workspace";
import type { SignedUpload } from "@/lib/upload";

const run = randomUUID().slice(0, 8);
const userA = openWorkspace({ userId: `user_check_a_${run}` }).workspaceId;
const userB = openWorkspace({ userId: `user_check_b_${run}` }).workspaceId;
/** A team A has open. Its photos are the team's, not A's. */
const team = openWorkspace({ userId: userA, orgId: `org_check_${run}` }).workspaceId;
let failures = 0;
/** Everything that might exist afterwards, even if a refusal failed to refuse. */
const made: { publicId: string; type: string; resourceType: string }[] = [];

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** A solid grey square PNG. */
function png(size: number, grey: number): Blob {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size, grey)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new Blob([Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))])]);
}

const gif = new Blob([Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64")]);

async function post(url: string, fields: Record<string, string>, file: Blob) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  body.set("file", file, "photo");
  if (fields.public_id) {
    made.push({
      publicId: fields.public_id,
      type: fields.type ?? "upload",
      resourceType: url.includes("/raw/") ? "raw" : "image",
    });
  }
  const response = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
  const json = (await response.json()) as { etag?: string; error?: { message: string } };
  return { status: response.status, etag: json.etag, message: json.error?.message ?? "" };
}

async function refusedUpload(name: string, upload: SignedUpload, change: Record<string, string>, file: Blob = png(8, 90)) {
  const result = await post(upload.url, { ...upload.fields, ...change }, file);
  check(`upload refused: ${name}`, result.status === 400 || result.status === 401, `${result.status}`);
}

async function statusOf(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  await response.arrayBuffer();
  return response.status;
}

async function refusedView(name: string, url: string) {
  const status = await statusOf(url);
  check(`view refused: ${name}`, status === 401 || status === 404, `${status}`);
}

async function uploads() {
  const { cloud_name, api_secret } = credentials();

  // A's photo goes in, and only A finds it.
  const photo = signUpload(userA);
  const publicId = photo.fields.public_id!;
  const first = await post(photo.url, photo.fields, png(64, 90));
  check("A's signed upload is accepted", first.status === 200, `${first.status} ${first.message}`);
  const [found, foundByB, foundNothing] = await Promise.all([
    findUpload(userA, photo.uploadId),
    findUpload(userB, photo.uploadId),
    findUpload(userA, randomUUID()),
  ]);
  check("A's lookup finds it, with Cloudinary's size and format", found?.width === 64 && found.height === 64 && found.format === "png");
  check("B's lookup of A's upload id finds nothing", foundByB === null);
  check("an id nobody uploaded finds nothing", foundNothing === null);

  const teamPhoto = signUpload(team);
  const teamPost = await post(teamPhoto.url, teamPhoto.fields, png(8, 90));
  const [foundByTeam, foundByMember] = await Promise.all([findUpload(team, teamPhoto.uploadId), findUpload(userA, teamPhoto.uploadId)]);
  check("a photo uploaded in a team is found from the team", teamPost.status === 200 && foundByTeam !== null);
  check("the same person's personal workspace doesn't find it", foundByMember === null);

  const second = await post(photo.url, photo.fields, png(64, 200));
  check("a second upload to the same place keeps the first image", first.etag !== undefined && second.etag === first.etag, `${second.status}`);

  // Uploads the server didn't sign, or signed differently.
  const unsigned = signUpload(userA);
  const bare: Record<string, string> = { ...unsigned.fields };
  delete bare.signature;
  const other = signUpload(userB);
  const old = signUpload(userA);
  const params: Record<string, string> = { ...old.fields, timestamp: String(Math.floor(Date.now() / 1000) - 2 * 60 * 60) };
  delete params.signature;
  delete params.api_key;
  const signature = cloudinary.utils.api_sign_request(params, api_secret);
  await Promise.all([
    refusedUpload("no signature", { ...unsigned, fields: bare }, {}),
    refusedUpload("signed for A, sent to B's folder", signUpload(userA), { public_id: other.fields.public_id! }),
    refusedUpload("switched to public", signUpload(userA), { type: "upload" }),
    refusedUpload("overwrite switched on", signUpload(userA), { overwrite: "true" }),
    refusedUpload("tagged as another user", signUpload(userA), { tags: `user:${userB}` }),
    refusedUpload("signature two hours old", old, { timestamp: params.timestamp!, signature }),
    refusedUpload("a GIF", signUpload(userA), {}, gif),
  ]);

  // The resource type is in the URL, so it isn't signed. The lookup has to catch it.
  const raw = signUpload(userA);
  await post(raw.url.replace("/image/", "/raw/"), raw.fields, png(8, 90));
  check("a file sent as raw never passes the lookup", (await findUpload(userA, raw.uploadId)) === null);

  // Viewing.
  const signed = signedImageUrl(publicId, 32);
  check("A's signed URL opens", (await statusOf(signed)) === 200);
  const base = `https://res.cloudinary.com/${cloud_name}/image`;
  const resized = signed.replace("h_32", "h_48").replace("w_32", "w_48");
  check("the size in a signed URL can be found to change", resized !== signed);
  await Promise.all([
    refusedView("original, no signature", `${base}/authenticated/${publicId}.png`),
    refusedView("resized, no signature", `${base}/authenticated/c_limit,h_32,w_32/${publicId}.png`),
    refusedView("as a public image", `${base}/upload/${publicId}.png`),
    refusedView("one size's signature on another size", resized),
    refusedView("A's signature on B's path", signed.replace(userA, userB)),
  ]);
}

async function cleanUp() {
  await Promise.all(
    made.map(({ publicId, type, resourceType }) => {
      if (!publicId.includes(run)) throw new Error(`Refusing to delete ${publicId}: this run didn't make it.`);
      return withTimeout(
        cloudinary.uploader.destroy(publicId, { ...credentials(), type, resource_type: resourceType, invalidate: true }),
      );
    }),
  );
  const left = await Promise.all(
    [userA, userB, team].map((owner) =>
      withTimeout(cloudinary.api.resources_by_tag(ownerOf(owner).tag, { ...credentials(), type: "authenticated" })),
    ),
  );
  check("the script's files are gone", left.every((page) => (page.resources as unknown[]).length === 0));
}

async function main() {
  try {
    await uploads();
  } finally {
    await cleanUp();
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
