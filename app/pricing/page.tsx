import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountButton } from "@/components/account-button";
import { AppHeader } from "@/components/app-header";
import { PlanAction, PlanActionFallback } from "@/components/pricing/plan-action";
import { PlanCard } from "@/components/pricing/plan-card";
import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { ImageTile } from "@/components/ui/image-tile";
import { Pill } from "@/components/ui/pill";
import { getWorkspace } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import { PLANS, type Plan, type PlanKey } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Pricing · AdMuse",
  description: "Start free, or get more ads each month with Pro and Team.",
};

const { free, pro, team } = PLANS;

/** The only part that knows who is visiting. This page is public, so there may be nobody. */
async function PricingHeader() {
  const workspace = await getWorkspace();
  if (!workspace) return <AppHeader active="pricing" className="shrink-0" />;
  // Prices must show even when the database doesn't answer.
  const usage = await getUsage(workspace.workspaceId, workspace.entitlements.generations).catch((error: unknown) => {
    console.error("Pricing: could not read usage", error);
    return undefined;
  });
  return (
    <AppHeader
      active="pricing"
      credits={usage?.left}
      account={<AccountButton />}
      className="shrink-0"
    />
  );
}

function history({ historyDays }: Plan): string {
  return historyDays === null ? "Full chat history" : `${historyDays} days of chat history`;
}

/** Depends on who is visiting, so it streams in and the prices don't wait for it. */
function action(plan: PlanKey) {
  return (
    <Suspense fallback={<PlanActionFallback plan={plan} />}>
      <PlanAction plan={plan} />
    </Suspense>
  );
}

export default function PricingPage() {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-3 sm:p-4 lg:gap-8 lg:p-6">
      <Suspense fallback={<AppHeader active="pricing" className="shrink-0" />}>
        <PricingHeader />
      </Suspense>

      <main className="mx-auto w-full max-w-7xl flex-1">
        <CornerFrame className="p-4 sm:p-6 lg:p-8">
          <div className="flex items-center justify-between gap-10">
            <div className="py-2">
              <Pill tone="subtle" className="h-10 px-5 text-nav">
                Pricing
                <ArrowRight aria-hidden />
              </Pill>
              <h1 className="mt-6 font-display text-h1 uppercase lg:text-title">
                Choose <br />
                your plan
              </h1>
              <p className="mt-4 max-w-xs">Generate, edit and create high-impact product ads with AI.</p>
            </div>
            <div className="relative shrink-0 max-md:hidden lg:mr-8">
              <span aria-hidden className="glow-streak absolute top-16 -left-36 h-6 w-44 -rotate-50" />
              <CornerFrame arm="sm" className="p-3">
                <ImageTile
                  src="/sample/perfume-ad.webp"
                  alt="Green Lumière perfume bottle on water with white lilies"
                  sizes="320px"
                  priority
                  className="h-64 w-80 rounded-lg [&_img]:object-[50%_42%]"
                />
              </CornerFrame>
            </div>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-3 lg:gap-6">
            <PlanCard
              plan={free}
              tone="subtle"
              description="Try AdMuse on your own product."
              features={[
                { id: "generations", label: <><strong>{free.generations}</strong> generations / month</> },
                { id: "variations", label: <><strong>{free.variations}</strong> variations per prompt</> },
                { id: "sizes", label: "1:1, 4:5 and 16:9 sizes" },
                { id: "history", label: history(free) },
              ]}
              action={action("free")}
            />
            <PlanCard
              plan={pro}
              tone="mint"
              featured
              description="For creators and small businesses."
              includes={`Everything in ${free.name}, plus`}
              features={[
                { id: "generations", label: <><strong>{pro.generations}</strong> generations / month</> },
                { id: "variations", label: <><strong>{pro.variations}</strong> variations per prompt</> },
                ...(pro.hdDownload ? [{ id: "hd", label: "HD downloads and upscaling" }] : []),
                { id: "history", label: history(pro) },
              ]}
              action={action("pro")}
            />
            <PlanCard
              plan={team}
              tone="outline"
              description="For teams making ads together."
              includes={`Everything in ${pro.name}, plus`}
              features={[
                { id: "generations", label: <><strong>{team.generations}</strong> generations / month, shared</> },
                { id: "people", label: <>Up to <strong>{team.people}</strong> people</> },
              ]}
              action={action("team")}
            />
          </div>
        </CornerFrame>
      </main>

      <footer className="flex items-center justify-between rounded-b-xl border-hairline border-t-0 border-line/60 px-4 py-5 sm:px-8">
        <Barcode className="h-5" />
        <p className="flex items-center gap-4 font-display text-label text-muted uppercase">
          AdMuse / Pricing
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 bg-muted" />
            <span className="size-2.5 bg-muted" />
            <span className="size-2.5 bg-muted" />
          </span>
        </p>
      </footer>
    </div>
  );
}
