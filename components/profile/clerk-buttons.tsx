"use client";

import { useClerk } from "@clerk/nextjs";
import { CreditCard, LogOut, Pencil, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { NavButton } from "@/components/ui/nav-item";

// The buttons that open Clerk's own windows. The page a window starts on is an
// experimental prop, so check these when @clerk/nextjs is upgraded.

const ROW = "h-12 rounded-md text-body";

export function EditProfileButton() {
  const { openUserProfile, loaded } = useClerk();
  return (
    <Button variant="secondary" icon={Pencil} disabled={!loaded} onClick={() => openUserProfile()} className="h-12 text-body normal-case">
      Edit Profile
    </Button>
  );
}

export function EditPictureButton({ className }: { className?: string }) {
  const { openUserProfile, loaded } = useClerk();
  return <IconButton icon={Pencil} label="Change your picture" shape="round" disabled={!loaded} onClick={() => openUserProfile()} className={className} />;
}

export function ChangePasswordButton({ hasPassword }: { hasPassword: boolean }) {
  const { openUserProfile, loaded } = useClerk();
  return (
    <Button
      variant="secondary"
      disabled={!loaded}
      onClick={() => openUserProfile({ __experimental_startPath: "/security" })}
      aria-label={hasPassword ? "Change password" : "Set a password"}
      className="h-9 min-w-28 text-body-sm normal-case"
    >
      {hasPassword ? "Change" : "Set"}
    </Button>
  );
}

/** team: an admin has a team open, so its plan is the one to show. */
export function BillingRow({ team }: { team: boolean }) {
  const { openUserProfile, openOrganizationProfile, loaded } = useClerk();
  function open() {
    if (team) openOrganizationProfile({ __experimental_startPath: "/organization-billing" });
    else openUserProfile({ __experimental_startPath: "/billing" });
  }
  return (
    <NavButton icon={CreditCard} disabled={!loaded} onClick={open} className={ROW}>
      Plan &amp; Billing
    </NavButton>
  );
}

export function SettingsRow() {
  const { openUserProfile, loaded } = useClerk();
  return (
    <NavButton icon={SlidersHorizontal} disabled={!loaded} onClick={() => openUserProfile()} className={ROW}>
      Account Settings
    </NavButton>
  );
}

export function SignOutRow() {
  const { signOut, loaded } = useClerk();
  const [leaving, setLeaving] = useState(false);

  function leave() {
    setLeaving(true);
    signOut().catch(() => setLeaving(false));
  }
  return (
    <NavButton icon={LogOut} disabled={!loaded || leaving} onClick={leave} className={ROW}>
      Sign Out
    </NavButton>
  );
}
