import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge only knows Tailwind's default token names. Without this list it
// reads `text-h1` as a color and drops it when `text-ink` comes later. Keep these
// names in step with the @theme block in app/globals.css.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: ["cream", "ink", "mint", "teal", "yellow", "surface", "line", "muted", "subtle", "danger"],
      font: ["display", "sans"],
      text: ["specimen", "hero", "title", "h1", "h2", "section", "eyebrow", "nav", "body", "body-sm", "label", "caption"],
      radius: ["sm", "md", "lg", "xl", "full"],
      shadow: ["panel", "glow-teal", "glow-yellow"],
      animate: ["shimmer"],
    },
    classGroups: {
      "border-w": [{ border: ["hairline"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
