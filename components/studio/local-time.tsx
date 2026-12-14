"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * "10:24" for today, "Oct 26" for other days, in the reader's own time zone.
 * Renders an empty <time> on the server, then fills in once hydrated, so the
 * server never needs the clock and the markup never mismatches.
 */
export function LocalTime({ iso, className }: { iso: string; className?: string }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <time dateTime={iso} className={className}>
      {hydrated ? format(iso) : "\u00a0"}
    </time>
  );
}

function format(iso: string): string {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
