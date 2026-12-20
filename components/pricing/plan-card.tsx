import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Divider } from "@/components/ui/divider";
import { Panel } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import type { Plan } from "@/lib/plans";

type PlanCardProps = {
  plan: Plan;
  tone: "subtle" | "mint" | "outline";
  /** One line on who the plan is for. */
  description: string;
  /** Shown above the list, as in "Everything in Free, plus". */
  includes?: string;
  features: { id: string; label: ReactNode }[];
  /** Adds the teal streak in the corner. */
  featured?: boolean;
  /** The button. It sits at the bottom, level with the other cards. */
  action: ReactNode;
};

/** One plan on the pricing page. Put cards in a grid, so they share a height. */
export function PlanCard({ plan, tone, description, includes, features, featured, action }: PlanCardProps) {
  const headingId = `plan-${plan.key}`;
  return (
    <Panel
      aria-labelledby={headingId}
      className="relative flex flex-col overflow-hidden rounded-xl border-ink p-6 sm:p-8"
    >
      {featured && (
        <span aria-hidden className="glow-streak pointer-events-none absolute top-10 -right-20 h-16 w-72 rotate-45 blur-xl!" />
      )}
      <h2 id={headingId} className="relative flex">
        <Pill tone={tone} className="h-10 px-5 text-nav font-bold">
          {plan.name}
        </Pill>
      </h2>
      <p className="relative mt-6 flex items-baseline gap-2">
        <span className="font-display text-title">${plan.price}</span>
        <span>/ month</span>
      </p>
      <p className="mt-3 text-muted">{description}</p>
      <Divider className="my-6" />
      {includes && <p className="mb-4 font-medium">{includes}</p>}
      <ul className="mb-8 flex flex-col gap-3">
        {features.map(({ id, label }) => (
          <li key={id} className="flex gap-3">
            <Check className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>{label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto">{action}</div>
    </Panel>
  );
}
