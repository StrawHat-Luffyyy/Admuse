"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * Prints a token's live value from app/globals.css, so a swatch label can never
 * drift from the color it shows.
 */
export function TokenHex({ token }: { token: `--${string}` }) {
  const value = useSyncExternalStore(
    noSubscribe,
    () => getComputedStyle(document.documentElement).getPropertyValue(token).trim().toUpperCase(),
    () => "",
  );
  return <span suppressHydrationWarning>{value || " "}</span>;
}
