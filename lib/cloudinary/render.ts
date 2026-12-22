import "server-only";
import type { AspectRatio } from "@/lib/aspect";
import { signedUrl } from "@/lib/cloudinary/delivery";

// One finished ad: cut to a size, with its headline drawn on top. Nothing here is
// stored. Each result is a signed URL, so changing the headline costs nothing.
// The 16:9 and 9:16 pictures are the exception: each must already be a stored fill.

type Source = { publicId: string; width: number; height: number };
export type Frame = { width: number; height: number };

const RATIO: Record<AspectRatio, number> = { "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9, "9:16": 9 / 16 };

/** The largest frame of this shape inside the image, so nothing is enlarged. */
export function frameOf({ width, height }: Frame, ratio: AspectRatio): Frame {
  const shape = RATIO[ratio];
  return width / height > shape ? { width: Math.round(height * shape), height } : { width, height: Math.round(width / shape) };
}

/**
 * Letters and digits are encoded once and symbols twice. Encoded once, a comma or
 * slash would end the text, and $(name) would be read as a variable.
 */
function encodeText(text: string): string {
  return [...text]
    .map((char) => (/[\p{L}\p{M}\p{N} ]/u.test(char) || char > "\u007f" ? encodeURIComponent(char) : `%25${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`))
    .join("");
}

/** How wide a word is drawn at most, in font sizes. On the high side, because a word that doesn't fit is cut off. */
function widthOf(word: string): number {
  return [...word].reduce((sum, char) => sum + (/[a-z0-9.,:;!?'’‘-]/.test(char) && !/[mw]/.test(char) ? 0.7 : 1.1), 0);
}

/**
 * Space Grotesk draws boxes for letters it lacks. A fallback must really have the
 * letters too, or lines are measured wrongly and Cloudinary cuts the last word. The @
 * stays encoded, or the signature of a private image is refused.
 */
function fontOf(text: string, size: number): string {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return `WenQuanYi%20Zen%20Hei_${size}_bold_center`;
  return `${/\p{Script=Cyrillic}/u.test(text) ? "Montserrat" : "Space%20Grotesk"}%40google_${size}_700_center`;
}

/** Where the headline starts, as a part of the height. On 9:16, Instagram covers the top 14% with the profile icon. */
function headlineTop(ratio: AspectRatio): number {
  return ratio === "9:16" ? 0.15 : 0.07;
}

/** The text must come from lib/headline.ts: one character that can't be drawn breaks the image. */
function headlineLayer(text: string, frame: Frame, ratio: AspectRatio): string {
  const short = Math.min(frame.width, frame.height);
  const line = Math.round(Math.min(frame.width * 0.84, short * 1.2));
  const wanted = short * (text.length <= 20 ? 0.09 : text.length <= 40 ? 0.07 : 0.055);
  const size = Math.max(1, Math.floor(Math.min(wanted, ...text.split(" ").map((word) => line / widthOf(word)))));
  return [
    `c_fit,co_white,l_text:${fontOf(text, size)}:${encodeText(text)},w_${line}`,
    `co_black,e_shadow:60,x_0,y_${Math.max(1, Math.round(size / 18))}`,
    `fl_layer_apply,g_north,y_${Math.round(frame.height * headlineTop(ratio))}`,
  ].join("/");
}

/** The same shape with its longest side at most this long. */
function shrinkTo({ width, height }: Frame, longest: number): Frame {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** The longest side of a picture on screen: twice the size it is shown. */
const SCREEN_SIZE = 1600;

/**
 * The same picture twice: to look at, and as a JPG that saves under the given name.
 * Both stop at `longest`, because a bigger picture on screen could just be saved from there.
 * The returned size is the download's. The screen's is made from the finished download and
 * shrunk last, so both show the same cut and the same lines of text.
 */
export function renderAd(source: Source, ratio: AspectRatio, headline: string | null, fileName: string, longest = Infinity): { src: string; download: string } & Frame {
  if (!/^[a-z0-9-]+$/.test(fileName)) throw new Error("A download's name may only have a-z, 0-9 and hyphens.");
  const frame = shrinkTo(frameOf(source, ratio), longest);
  const picture = [`c_fill,g_auto,h_${frame.height},w_${frame.width}`, ...(headline ? [headlineLayer(headline, frame, ratio)] : [])].join("/");
  return {
    ...frame,
    src: signedUrl(source.publicId, `${picture}/${Math.max(frame.width, frame.height) > SCREEN_SIZE ? `c_limit,h_${SCREEN_SIZE},w_${SCREEN_SIZE}/` : ""}f_auto,q_auto`),
    download: signedUrl(source.publicId, `${picture}/f_jpg,fl_attachment:${fileName},q_auto:best`),
  };
}

/** "morning-light-mug-ad-2-version-3-4x5". Letters outside a-z are dropped, so some titles leave only "admuse". */
export function fileNameOf(title: string, ad: number, version: number, ratio: AspectRatio): string {
  const words = title.normalize("NFKD").replace(/[\p{M}'’]/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${words || "admuse"}-ad-${ad}${version > 1 ? `-version-${version}` : ""}-${ratio.replace(":", "x")}`;
}
