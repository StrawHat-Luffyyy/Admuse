// What a headline may say. The browser and the server both use this: the text
// becomes part of an image URL, and one character Cloudinary can't draw breaks
// the whole image, so only characters that are known to render get through.

export const HEADLINE_MAX = 80;
/** A longer word doesn't fit on a line, and Cloudinary cuts it off without an error. */
const WORD_MAX = 24;

const ALLOWED = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー0-9 .,:;!?'"’‘“”–—()&%$€£¥+=/#@*¡¿…、，。・！？「」-]*$/u;

/** The headline to save ("" for none), or why it can't be used. */
export function parseHeadline(input: string): { headline: string } | { error: string } {
  const headline = input.normalize("NFC").replace(/\s+/g, " ").trim();
  if (headline.length > HEADLINE_MAX) return { error: `Keep it under ${HEADLINE_MAX + 1} characters.` };
  if (!ALLOWED.test(headline)) return { error: "Use letters, numbers and simple punctuation. Emoji and some alphabets can't be drawn." };
  if (headline.split(" ").some((word) => word.length > WORD_MAX)) return { error: `Keep each word under ${WORD_MAX + 1} characters.` };
  return { headline };
}
