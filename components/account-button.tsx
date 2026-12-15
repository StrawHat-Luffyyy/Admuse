"use client";

import { UserButton } from "@clerk/nextjs";
import { userButtonAppearance, userRowAppearance } from "@/lib/clerk-appearance";
import { cn } from "@/lib/cn";

type AccountButtonProps = {
  /** "avatar" for the header, "row" (avatar and name, full width) for the sidebar. */
  variant?: "avatar" | "row";
  className?: string;
};

/**
 * Clerk's account menu: Manage account and Sign out. The wrapper keeps its
 * size while Clerk's UI loads, so nothing jumps.
 */
export function AccountButton({ variant = "avatar", className }: AccountButtonProps) {
  const row = variant === "row";
  return (
    <div className={cn(row ? "flex min-h-14 w-full items-center" : "size-11 shrink-0 max-sm:size-9", className)}>
      <UserButton showName={row} appearance={row ? userRowAppearance : userButtonAppearance} />
    </div>
  );
}
