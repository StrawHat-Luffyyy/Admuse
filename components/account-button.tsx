"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { accountMenuLocalization } from "@/lib/clerk-appearance";
import { cn } from "@/lib/cn";

// Client only: ClerkProvider is static (Cache Components), so the server can't
// know the session and would render the menu differently from the browser.
// Clerk calls these components a preview, so check this menu when @clerk/nextjs
// is upgraded.
const ClerkSwitcher = dynamic(
  () =>
    import("@clerk/nextjs/preview").then(({ UIProvider, Switcher }) => {
      // Chats belong to one workspace, so every change of workspace starts at the studio.
      function ClerkSwitcher({ row }: { row: boolean }) {
        return (
          <UIProvider
            localization={accountMenuLocalization}
            profile={{ organizationProfileProps: { afterLeaveOrganizationUrl: "/studio" } }}
          >
            <Switcher
              showTriggerLabel={row}
              triggerVariant={row ? "full" : "condensed"}
              triggerBadge={false}
              afterSelectOrganizationUrl="/studio"
              afterSelectPersonalUrl="/studio"
              afterCreateOrganizationUrl="/studio"
              fallback={<Skeleton className={row ? "h-12 w-full rounded-md" : "size-full rounded-full"} />}
            />
          </UIProvider>
        );
      }
      return ClerkSwitcher;
    }),
  { ssr: false },
);

// Clerk's trigger takes no className, so the wrapper sizes its parts.
const avatarClasses =
  "grid size-11 shrink-0 place-items-center max-sm:size-9 [&_.cl-avatar]:size-full [&_.cl-switcher-trigger]:size-full [&_.cl-switcher-trigger]:p-0";
const rowClasses =
  "flex min-h-14 w-full items-center [&_.cl-switcher-avatar]:size-10 [&_.cl-switcher-trigger]:w-full [&_.cl-switcher-trigger]:justify-start [&_.cl-switcher-trigger]:gap-3";

type AccountButtonProps = {
  /** "avatar" for the header, "row" (avatar and name, full width) for the sidebar. */
  variant?: "avatar" | "row";
  className?: string;
};

/**
 * Clerk's account menu: switch between Personal and teams, create a team, invite
 * people, accept invitations, settings and sign out. The wrapper keeps its size
 * while Clerk's UI loads, so nothing jumps.
 */
export function AccountButton({ variant = "avatar", className }: AccountButtonProps) {
  const row = variant === "row";
  return (
    <div
      data-account-menu={variant}
      className={cn(row ? rowClasses : avatarClasses, className)}
    >
      <ClerkSwitcher row={row} />
    </div>
  );
}
