// The sample chats, as development data. prisma/seed.ts writes them for one
// user. Images are files in public/sample/ (see lib/data/sample-images.ts).
// perfume-ad-2 and -3 are cropped from prompt-assets/admuse-studio.png.

export type SampleImage = { file: string; format: "webp" | "png"; width: number; height: number };

export type SampleVariation =
  | { key: string; status: "succeeded"; image: SampleImage }
  | { key: string; status: "queued" | "running" }
  | { key: string; status: "failed"; error: string };

export type SampleMessage =
  | { role: "user"; text: string; at: string }
  | { role: "assistant"; text: string; at: string; variations?: SampleVariation[] };

export type SampleChat = {
  key: string;
  title: string;
  product: SampleImage;
  /** The key of the variation shown in the preview. */
  selected: string | null;
  messages: SampleMessage[];
};

const image = (file: string, format: SampleImage["format"], width: number, height: number): SampleImage => ({
  file,
  format,
  width,
  height,
});

const PRODUCTS = {
  perfume: image("perfume-product", "webp", 1254, 1254),
  sneaker: image("sneaker-product", "webp", 1448, 1086),
  headphones: image("headphone-product", "webp", 1448, 1086),
  coffee: image("coffee-product", "webp", 1448, 1086),
};

const ADS = {
  perfume: [
    image("perfume-ad", "webp", 1122, 1402),
    image("perfume-ad-2", "png", 122, 135),
    image("perfume-ad-3", "png", 122, 135),
  ],
  sneaker: image("sneaker-ad", "webp", 1122, 1402),
  headphones: image("headphone-ad", "webp", 1122, 1402),
  skincare: image("skincare-ad", "webp", 1122, 1402),
  coffee: image("coffee-ad", "webp", 1122, 1402),
};

/** Today at hh:mm UTC, so the perfume chat is the newest. */
function today(now: Date, hours: number, minutes: number): string {
  const d = new Date(now);
  d.setUTCHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function sampleChats(now: Date): SampleChat[] {
  const t = (h: number, m: number) => today(now, h, m);

  return [
    {
      key: "perfume-campaign",
      title: "Perfume Campaign",
      product: PRODUCTS.perfume,
      selected: "perfume-v1",
      messages: [
        { role: "user", text: "Create a luxury perfume campaign for our new fragrance.", at: t(10, 24) },
        {
          role: "assistant",
          text: "Got it. I'll generate a high-end product ad with a refined, editorial look.\n\nPrefer any specific style or mood?",
          at: t(10, 24),
        },
        { role: "user", text: "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.", at: t(10, 25) },
        {
          role: "assistant",
          text: "Perfect. Here are 3 ad concepts for your perfume.",
          at: t(10, 25),
          variations: [
            { key: "perfume-v1", status: "succeeded", image: ADS.perfume[0] },
            { key: "perfume-v2", status: "succeeded", image: ADS.perfume[1] },
            { key: "perfume-v3", status: "succeeded", image: ADS.perfume[2] },
          ],
        },
      ],
    },
    {
      // Done, then Generating.
      key: "sneaker-launch",
      title: "Sneaker Launch",
      product: PRODUCTS.sneaker,
      selected: "sneaker-v1",
      messages: [
        { role: "user", text: "A fresh launch ad for our new sneaker. Soft greens, water, flowers.", at: "2026-10-26T15:09:00Z" },
        {
          role: "assistant",
          text: "Here's your first concept.",
          at: "2026-10-26T15:10:00Z",
          variations: [{ key: "sneaker-v1", status: "succeeded", image: ADS.sneaker }],
        },
        { role: "user", text: "Now try a bolder, high-energy version on concrete.", at: "2026-10-26T15:12:00Z" },
        {
          role: "assistant",
          text: "On it. Making 3 concepts now.",
          at: "2026-10-26T15:12:00Z",
          variations: [
            { key: "sneaker-v2", status: "running" },
            { key: "sneaker-v3", status: "running" },
            { key: "sneaker-v4", status: "running" },
          ],
        },
      ],
    },
    {
      // Done and Failed in one reply.
      key: "headphone-ad",
      title: "Headphone Ad",
      product: PRODUCTS.headphones,
      selected: "headphone-v1",
      messages: [
        { role: "user", text: "Calm, airy ad for our over-ear headphones. Mint and cream, a little gold.", at: "2026-10-25T11:00:00Z" },
        {
          role: "assistant",
          text: "Here are your concepts. One didn't come through.",
          at: "2026-10-25T11:02:00Z",
          variations: [
            { key: "headphone-v1", status: "succeeded", image: ADS.headphones },
            { key: "headphone-v2", status: "failed", error: "The image service refused this request." },
          ],
        },
      ],
    },
    {
      // Done, then Waiting.
      key: "skincare-product",
      title: "Skincare Product",
      product: ADS.skincare,
      selected: "skincare-v1",
      messages: [
        { role: "user", text: "Soft, dewy ad for our skincare cream. Water and lilies.", at: "2026-10-24T09:30:00Z" },
        {
          role: "assistant",
          text: "Here's your concept.",
          at: "2026-10-24T09:31:00Z",
          variations: [{ key: "skincare-v1", status: "succeeded", image: ADS.skincare }],
        },
        { role: "user", text: "Make two more with morning sunlight.", at: "2026-10-24T09:34:00Z" },
        {
          role: "assistant",
          text: "Queued. Your 2 concepts start shortly.",
          at: "2026-10-24T09:34:00Z",
          variations: [
            { key: "skincare-v2", status: "queued" },
            { key: "skincare-v3", status: "queued" },
          ],
        },
      ],
    },
    {
      key: "coffee-brand",
      title: "Coffee Brand",
      product: PRODUCTS.coffee,
      selected: "coffee-v1",
      messages: [
        { role: "user", text: "Elegant café ad for our house blend. Mint, lilies, a few beans.", at: "2026-10-22T16:44:00Z" },
        {
          role: "assistant",
          text: "Here's a concept for your blend.",
          at: "2026-10-22T16:45:00Z",
          variations: [{ key: "coffee-v1", status: "succeeded", image: ADS.coffee }],
        },
      ],
    },
  ];
}

/** Someone else's chat. Opening it as any other user must look like a missing chat. */
export const OTHER_USER_ID = "user_other";

export const otherUserChat: SampleChat = {
  key: "other-user-chat",
  title: "Not yours",
  product: PRODUCTS.coffee,
  selected: null,
  messages: [{ role: "user", text: "Private prompt.", at: "2026-10-20T10:00:00Z" }],
};
