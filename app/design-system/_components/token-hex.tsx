"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

// The CSS minifier shortens #ffdd55 to #fd5, so expand it back for the label.
function expandHex(value: string) {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : value;
}

/**
 * Prints a token's live value from app/globals.css, so a swatch label can never
 * drift from the color it shows.
 */
export function TokenHex({ token }: { token: `--${string}` }) {
  const value = useSyncExternalStore(
    noSubscribe,
    () => expandHex(getComputedStyle(document.documentElement).getPropertyValue(token).trim()).toUpperCase(),
    () => "",
  );
  return <span suppressHydrationWarning>{value || " "}</span>;
}
