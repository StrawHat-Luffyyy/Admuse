import Link from "next/link";
import type { ReactNode } from "react";
import { BuyButton, CreateTeamButton, ManageButton, PersonalButton } from "@/components/pricing/plan-buttons";
import { Button, buttonVariants } from "@/components/ui/button";
import { getWorkspace } from "@/lib/auth";
import { planIds } from "@/lib/billing";
import { cn } from "@/lib/cn";
import { PLANS, type PlanKey } from "@/lib/plans";
import { salesOpen } from "@/lib/sales";
import { isTeam } from "@/lib/workspace";

const SIZE = "h-13 w-full text-body";
/** Pro is the page's one main action. */
const VARIANT = { free: "secondary", pro: "action", team: "secondary" } as const;

/** A button with nothing to press: the plan you have, or one you can't change from here. */
function Off({ plan, children }: { plan: PlanKey; children: ReactNode }) {
  return (
    <Button variant="secondary" disabled className={SIZE}>
      <span>
        <span className="sr-only">{PLANS[plan].name}: </span>
        {children}
      </span>
    </Button>
  );
}

/** Above the button, so the buttons of all three cards stay level. */
function Note({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-center text-caption text-muted">{children}</p>;
}

/** Same height as the real button, so the cards don't move when it arrives. */
export function PlanActionFallback({ plan }: { plan: PlanKey }) {
  return <Button variant={VARIANT[plan]} disabled aria-label={`${PLANS[plan].name}: loading`} className={SIZE} />;
}

/** The button of one plan card, for whoever is visiting and whatever they have open. */
export async function PlanAction({ plan }: { plan: PlanKey }) {
  const look = { variant: VARIANT[plan], className: SIZE };
  const session = await getWorkspace();
  // Whoever already pays keeps the button to change or cancel it.
  if (plan !== "free" && !salesOpen() && session?.entitlements.plan !== plan) return <Off plan={plan}>Coming soon</Off>;
  if (!session) {
    return (
      <Link href="/sign-up" className={cn(buttonVariants({ variant: look.variant }), SIZE)}>
        {plan === "free" ? "Get started" : `Get ${PLANS[plan].name}`}
      </Link>
    );
  }

  const { entitlements, isAdmin, workspaceId } = session;
  const current = entitlements.plan;
  const inTeam = isTeam(workspaceId);

  if (plan === "free") return <Off plan={plan}>{inTeam ? "Personal only" : current === "free" ? "Your plan" : "Included in Pro"}</Off>;

  if (plan === "pro" && inTeam) {
    return (
      <>
        <Note>Pro is for one person, not a team.</Note>
        <PersonalButton variant="secondary" className={SIZE}>Switch to Personal</PersonalButton>
      </>
    );
  }
  if (plan === "team" && !inTeam) {
    return (
      <>
        <Note>Already have one? Open it from the account menu.</Note>
        <CreateTeamButton {...look}>Create a team</CreateTeamButton>
      </>
    );
  }

  const buyer = plan === "pro" ? "user" : "organization";
  const mayBuy = plan === "pro" || isAdmin;
  if (current === plan) return mayBuy ? <ManageButton buyer={buyer} variant="secondary" className={SIZE}>Manage plan</ManageButton> : <Off plan={plan}>Your plan</Off>;
  if (!mayBuy) return <Off plan={plan}>Ask an admin to upgrade</Off>;

  const ids = await planIds();
  if (!ids) {
    return (
      <>
        <Note>Upgrades aren&apos;t available right now. Try again in a few minutes.</Note>
        <Off plan={plan}>Upgrade to {PLANS[plan].name}</Off>
      </>
    );
  }
  return <BuyButton planId={ids[plan]} buyer={buyer} {...look}>Upgrade to {PLANS[plan].name}</BuyButton>;
}
