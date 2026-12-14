// Sample chats for the studio until the database lands. Perfume photos are
// cropped from prompt-assets/admuse-studio.png; the rest are Unsplash stock
// placeholders (host allowed in next.config.ts). Replace or drop them when
// real data arrives.

import { ASPECT_RATIOS, type AspectRatio } from "@/lib/aspect";
import type { Chat, ImageRef, Message, Variation } from "@/lib/data/types";

export type StoredChat = Chat & { userId: string };

export const SAMPLE_USER_ID = "user_sample";

/** Bump when the seed changes, so a running dev server picks up the new one. */
export const SEED_VERSION = 2;
const OTHER_USER_ID = "user_other";

function local(src: string, alt: string, width: number, height: number): ImageRef {
  return { src, alt, width, height };
}

// placeholder: stock
function stock(id: string, alt: string): ImageRef {
  // A fixed size keeps originals (up to 6 MB) away from the optimizer.
  return { src: `https://images.unsplash.com/photo-${id}?w=1600&q=80`, alt, width: 1600, height: 1600, sample: true };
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

export const SAMPLE_PRODUCT: ImageRef = { ...local("/sample/perfume-product.png", "Sample product photo", 57, 56), sample: true };

/** Called once per server process, after a request arrived. */
export function seedChats(now: Date): StoredChat[] {
  const perfume = local("/sample/perfume-product.png", "Perfume bottle", 57, 56);
  const perfumeAds = [
    local("/sample/perfume-ad-1.png", "Lumière perfume on mint with white lilies and a glass arc", 422, 572),
    local("/sample/perfume-ad-2.png", "Lumière perfume on peach with floating petals", 122, 135),
    local("/sample/perfume-ad-3.png", "Lumière perfume with lilies and soft drapes", 122, 135),
  ];
  const sneaker = stock("1560769629-975ec94e6a86", "Pair of white sneakers on a box");
  const headphones = stock("1505740420928-5e560c06d30e", "Black headphones on yellow");
  const headphoneAds = [
    stock("1484704849700-f032a568e944", "Silver headphones on a wooden desk"),
    stock("1583394838336-acd977736f90", "Black headphones on white"),
  ];
  const skincare = stock("1620916566398-39f1143ab7be", "Skincare tube on white linen");
  const coffee = stock("1509042239860-f550ce710b93", "Lattes on a café table");
  const coffeeAds = [
    stock("1495474472287-4d71bcdd2085", "Hands holding lattes from above"),
    stock("1511920170033-f8396924c348", "Espresso cups and coffee beans"),
  ];
  const t = (h: number, m: number) => today(h, m, now);

  return [
    {
      userId: SAMPLE_USER_ID,
      id: "perfume-campaign",
      title: "Perfume Campaign",
      thumbnail: perfume,
      product: perfume,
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
          done("perfume-v1", perfumeAds[0]),
          done("perfume-v2", perfumeAds[1]),
          done("perfume-v3", perfumeAds[2]),
        ]),
      ],
    },
    {
      userId: SAMPLE_USER_ID,
      id: "sneaker-launch",
      title: "Sneaker Launch",
      thumbnail: sneaker,
      product: sneaker,
      updatedAt: at("2026-10-26T15:10:00Z"),
      selectedVariationId: null,
      messages: [
        user("sneaker-m1", "A bold launch ad for our new runner. Concrete, morning light, lots of energy.", at("2026-10-26T15:09:00Z")),
        assistant("sneaker-m2", "On it. Making 3 concepts now.", at("2026-10-26T15:10:00Z"), [
          { id: "sneaker-v1", status: "running" },
          { id: "sneaker-v2", status: "running" },
          { id: "sneaker-v3", status: "running" },
        ]),
      ],
    },
    {
      userId: SAMPLE_USER_ID,
      id: "headphone-ad",
      title: "Headphone Ad",
      thumbnail: headphones,
      product: headphones,
      updatedAt: at("2026-10-25T11:02:00Z"),
      selectedVariationId: "headphone-v1",
      messages: [
        user("headphone-m1", "Clean studio ad for our over-ear headphones. Warm wood, calm mood.", at("2026-10-25T11:00:00Z")),
        assistant("headphone-m2", "Here are your concepts. One didn't come through.", at("2026-10-25T11:02:00Z"), [
          done("headphone-v1", headphoneAds[0]),
          done("headphone-v2", headphoneAds[1]),
          { id: "headphone-v3", status: "failed", error: "The image service refused this request." },
        ]),
      ],
    },
    {
      userId: SAMPLE_USER_ID,
      id: "skincare-product",
      title: "Skincare Product",
      thumbnail: skincare,
      product: skincare,
      updatedAt: at("2026-10-24T09:30:00Z"),
      selectedVariationId: null,
      messages: [
        user("skincare-m1", "Soft, airy ad for our cleanser. White linen, morning sun.", at("2026-10-24T09:30:00Z")),
        assistant("skincare-m2", "Queued. Your 3 concepts start shortly.", at("2026-10-24T09:30:00Z"), [
          { id: "skincare-v1", status: "queued" },
          { id: "skincare-v2", status: "queued" },
          { id: "skincare-v3", status: "queued" },
        ]),
      ],
    },
    {
      userId: SAMPLE_USER_ID,
      id: "coffee-brand",
      title: "Coffee Brand",
      thumbnail: coffee,
      product: coffee,
      updatedAt: at("2026-10-22T16:45:00Z"),
      selectedVariationId: "coffee-v1",
      messages: [
        user("coffee-m1", "Cozy café ad for our house blend. Top-down, warm tones.", at("2026-10-22T16:44:00Z")),
        assistant("coffee-m2", "Here are 2 concepts for your blend.", at("2026-10-22T16:45:00Z"), [
          done("coffee-v1", coffeeAds[0]),
          done("coffee-v2", coffeeAds[1]),
        ]),
      ],
    },
    // Someone else's chat. Opening it must look exactly like a missing one (404).
    {
      userId: OTHER_USER_ID,
      id: "other-user-chat",
      title: "Not yours",
      thumbnail: coffee,
      product: coffee,
      updatedAt: at("2026-10-20T10:00:00Z"),
      selectedVariationId: null,
      messages: [user("other-m1", "Private prompt.", at("2026-10-20T10:00:00Z"))],
    },
  ];
}
