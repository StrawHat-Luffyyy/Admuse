// Sample chats for the studio until the database lands. Product photos and
// ads in public/sample/ were supplied for this purpose; perfume-ad-2 and -3 are
// cropped from prompt-assets/admuse-studio.png. Drop them when real data arrives.

import { ASPECT_RATIOS, type AspectRatio } from "@/lib/aspect";
import type { Chat, ImageRef, Message, Variation } from "@/lib/data/types";

export type StoredChat = Chat & { userId: string };

export const SAMPLE_USER_ID = "user_sample";

/** Bump when the seed changes, so a running dev server picks up the new one. */
export const SEED_VERSION = 4;
const OTHER_USER_ID = "user_other";

function local(src: string, alt: string, width: number, height: number): ImageRef {
  return { src, alt, width, height };
}

/**
 * shortcut: every size points at the original file, so downloads are uncropped
 * until Cloudinary signs a crop URL per size.
 */
function downloadsFor(image: ImageRef): Record<AspectRatio, string> {
  return Object.fromEntries(ASPECT_RATIOS.map((ratio) => [ratio, image.src])) as Record<AspectRatio, string>;
}

export function done(id: string, image: ImageRef): Variation {
  return { id, status: "succeeded", image, downloads: downloadsFor(image) };
}

function at(iso: string): string {
  return new Date(iso).toISOString();
}

/** Today at hh:mm, server time, so the perfume chat reads "10:24" as in the design. */
function today(hours: number, minutes: number, now: Date): string {
  const d = new Date(now);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

function user(id: string, text: string, createdAt: string): Message {
  return { id, role: "user", text, createdAt, variations: [] };
}

function assistant(id: string, text: string, createdAt: string, variations: Variation[] = []): Message {
  return { id, role: "assistant", text, createdAt, variations };
}

const PRODUCTS = {
  perfume: local("/sample/perfume-product.webp", "Lumière perfume bottle, pink, on grey", 1254, 1254),
  sneaker: local("/sample/sneaker-product.webp", "White and black low-top sneaker on grey", 1448, 1086),
  headphones: local("/sample/headphone-product.webp", "Black over-ear headphones on grey", 1448, 1086),
  coffee: local("/sample/coffee-product.webp", "Brewline coffee mug with lid on grey", 1448, 1086),
};

const ADS = {
  perfume: [
    local("/sample/perfume-ad.webp", "Lumière perfume on mint water with white lilies and a glass arc", 1122, 1402),
    local("/sample/perfume-ad-2.png", "Lumière perfume on peach with floating petals", 122, 135),
    local("/sample/perfume-ad-3.png", "Lumière perfume with lilies and soft drapes", 122, 135),
  ],
  sneaker: local("/sample/sneaker-ad.webp", "Cream and green sneaker on mint water with white lilies", 1122, 1402),
  headphones: local("/sample/headphone-ad.webp", "Cream and mint headphones on water with white lilies", 1122, 1402),
  skincare: local("/sample/skincare-ad.webp", "Lumière skincare cream jar on mint water with white lilies", 1122, 1402),
  coffee: local("/sample/coffee-ad.webp", "Lumière coffee cup on mint water with lilies and coffee beans", 1122, 1402),
};

/** New chats show this until uploads reach Cloudinary. */
export const SAMPLE_PRODUCT: ImageRef = { ...PRODUCTS.perfume, alt: "Sample product photo", sample: true };

/** Called once per server process, after a request arrived. */
export function seedChats(now: Date): StoredChat[] {
  const t = (h: number, m: number) => today(h, m, now);

  return [
    {
      userId: SAMPLE_USER_ID,
      id: "perfume-campaign",
      title: "Perfume Campaign",
      thumbnail: PRODUCTS.perfume,
      product: PRODUCTS.perfume,
      updatedAt: t(10, 25),
      selectedVariationId: "perfume-v1",
      messages: [
        user("perfume-m1", "Create a luxury perfume campaign for our new fragrance.", t(10, 24)),
        assistant(
          "perfume-m2",
          "Got it. I'll generate a high-end product ad with a refined, editorial look.\n\nPrefer any specific style or mood?",
          t(10, 24),
        ),
        user("perfume-m3", "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.", t(10, 25)),
        assistant("perfume-m4", "Perfect. Here are 3 ad concepts for your perfume.", t(10, 25), [
          done("perfume-v1", ADS.perfume[0]),
          done("perfume-v2", ADS.perfume[1]),
          done("perfume-v3", ADS.perfume[2]),
        ]),
      ],
    },
    {
      // Done, then Generating.
      userId: SAMPLE_USER_ID,
      id: "sneaker-launch",
      title: "Sneaker Launch",
      thumbnail: PRODUCTS.sneaker,
      product: PRODUCTS.sneaker,
      updatedAt: at("2026-10-26T15:12:00Z"),
      selectedVariationId: "sneaker-v1",
      messages: [
        user("sneaker-m1", "A fresh launch ad for our new sneaker. Soft greens, water, flowers.", at("2026-10-26T15:09:00Z")),
        assistant("sneaker-m2", "Here's your first concept.", at("2026-10-26T15:10:00Z"), [done("sneaker-v1", ADS.sneaker)]),
        user("sneaker-m3", "Now try a bolder, high-energy version on concrete.", at("2026-10-26T15:12:00Z")),
        assistant("sneaker-m4", "On it. Making 3 concepts now.", at("2026-10-26T15:12:00Z"), [
          { id: "sneaker-v2", status: "running" },
          { id: "sneaker-v3", status: "running" },
          { id: "sneaker-v4", status: "running" },
        ]),
      ],
    },
    {
      // Done and Failed in one reply.
      userId: SAMPLE_USER_ID,
      id: "headphone-ad",
      title: "Headphone Ad",
      thumbnail: PRODUCTS.headphones,
      product: PRODUCTS.headphones,
      updatedAt: at("2026-10-25T11:02:00Z"),
      selectedVariationId: "headphone-v1",
      messages: [
        user("headphone-m1", "Calm, airy ad for our over-ear headphones. Mint and cream, a little gold.", at("2026-10-25T11:00:00Z")),
        assistant("headphone-m2", "Here are your concepts. One didn't come through.", at("2026-10-25T11:02:00Z"), [
          done("headphone-v1", ADS.headphones),
          { id: "headphone-v2", status: "failed", error: "The image service refused this request." },
        ]),
      ],
    },
    {
      // Done, then Waiting.
      userId: SAMPLE_USER_ID,
      id: "skincare-product",
      title: "Skincare Product",
      thumbnail: ADS.skincare,
      product: ADS.skincare,
      updatedAt: at("2026-10-24T09:34:00Z"),
      selectedVariationId: "skincare-v1",
      messages: [
        user("skincare-m1", "Soft, dewy ad for our skincare cream. Water and lilies.", at("2026-10-24T09:30:00Z")),
        assistant("skincare-m2", "Here's your concept.", at("2026-10-24T09:31:00Z"), [done("skincare-v1", ADS.skincare)]),
        user("skincare-m3", "Make two more with morning sunlight.", at("2026-10-24T09:34:00Z")),
        assistant("skincare-m4", "Queued. Your 2 concepts start shortly.", at("2026-10-24T09:34:00Z"), [
          { id: "skincare-v2", status: "queued" },
          { id: "skincare-v3", status: "queued" },
        ]),
      ],
    },
    {
      userId: SAMPLE_USER_ID,
      id: "coffee-brand",
      title: "Coffee Brand",
      thumbnail: PRODUCTS.coffee,
      product: PRODUCTS.coffee,
      updatedAt: at("2026-10-22T16:45:00Z"),
      selectedVariationId: "coffee-v1",
      messages: [
        user("coffee-m1", "Elegant café ad for our house blend. Mint, lilies, a few beans.", at("2026-10-22T16:44:00Z")),
        assistant("coffee-m2", "Here's a concept for your blend.", at("2026-10-22T16:45:00Z"), [done("coffee-v1", ADS.coffee)]),
      ],
    },
    // Someone else's chat. Opening it must look exactly like a missing one (404).
    {
      userId: OTHER_USER_ID,
      id: "other-user-chat",
      title: "Not yours",
      thumbnail: PRODUCTS.coffee,
      product: PRODUCTS.coffee,
      updatedAt: at("2026-10-20T10:00:00Z"),
      selectedVariationId: null,
      messages: [user("other-m1", "Private prompt.", at("2026-10-20T10:00:00Z"))],
    },
  ];
}
