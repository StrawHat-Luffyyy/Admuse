// A Cloudinary effect is part of a transformation string, where / , : ; ( ) $
// and others are commands. Raw text could add its own steps, such as an overlay
// of someone else's private image, so only plain words are let through.

/** Letters of any language, digits, spaces, hyphens and apostrophes. Empty when nothing is left. */
export function plainWords(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}' -]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The name of the thing to remove: "Please remove the cup." becomes "the cup". */
export function thingToRemove(text: string): string {
  return plainWords(text)
    .replace(/^(?:please )?(?:remove|delete|erase)(?: |$)/i, "")
    .trim();
}
