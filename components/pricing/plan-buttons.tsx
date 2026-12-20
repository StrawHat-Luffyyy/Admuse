"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import { CheckoutButton, SubscriptionDetailsButton } from "@clerk/nextjs/experimental";
import { useRouter } from "next/navigation";
import { type ComponentProps, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

// The pricing buttons that open Clerk's own windows. The server picks which one
// a card gets (plan-action.tsx), and Clerk's server decides who may really buy.
// Clerk marks checkout as experimental, so check these when @clerk/nextjs is upgraded.

type Buyer = "user" | "organization";
type Look = Pick<ComponentProps<typeof Button>, "variant" | "className" | "children">;

/**
 * The plan travels in the session token, which lives a minute. Asking for a new
 * one now means the next page already has the new plan.
 */
function useFreshPlan() {
  const { getToken } = useAuth();
  const router = useRouter();
  return async () => {
    await getToken({ skipCache: true });
    router.refresh();
  };
}

/** Clerk throws for a team button while no team is open in this tab, as when another tab just switched. */
function useCanOpen(buyer: Buyer): boolean {
  const { isLoaded, isSignedIn, orgId } = useAuth();
  return Boolean(isLoaded && isSignedIn && (buyer === "user" || orgId));
}

/** Opens Clerk's checkout for one plan. */
export function BuyButton({ planId, buyer, ...look }: Look & { planId: string; buyer: Buyer }) {
  const refreshPlan = useFreshPlan();
  if (!useCanOpen(buyer)) return <Button {...look} disabled />;
  return (
    <CheckoutButton planId={planId} planPeriod="month" for={buyer} onSubscriptionComplete={() => void refreshPlan()} newSubscriptionRedirectUrl="/studio">
      <Button {...look} />
    </CheckoutButton>
  );
}

/** Opens Clerk's window for changing or canceling the plan. */
export function ManageButton({ buyer, ...look }: Look & { buyer: Buyer }) {
  const refreshPlan = useFreshPlan();
  if (!useCanOpen(buyer)) return <Button {...look} disabled />;
  return (
    <SubscriptionDetailsButton for={buyer} onSubscriptionCancel={() => void refreshPlan()}>
      <Button {...look} />
    </SubscriptionDetailsButton>
  );
}

/** Pro belongs to a person, so it is bought from Personal. */
export function PersonalButton(look: Look) {
  const { setActive, loaded } = useClerk();
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const [failed, setFailed] = useState(false);

  function open() {
    setFailed(false);
    startSwitch(async () => {
      try {
        await setActive({ organization: null });
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  }
  return (
    <>
      <Button {...look} onClick={open} loading={switching} disabled={!loaded} />
      {failed && <p role="alert" className="mt-3 text-center text-caption text-danger">That didn&apos;t go through. Try again.</p>}
    </>
  );
}

/** Opens Clerk's Create team window, then comes back here with the new team open. */
export function CreateTeamButton(look: Look) {
  const { openCreateOrganization, loaded } = useClerk();
  return <Button {...look} disabled={!loaded} onClick={() => openCreateOrganization({ afterCreateOrganizationUrl: "/pricing" })} />;
}
