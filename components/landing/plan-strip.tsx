import { Panel } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { PLANS, type Plan } from "@/lib/plans";
import { salesOpen } from "@/lib/sales";

const { free, pro, team } = PLANS;

const CARDS: { plan: Plan; tone: "subtle" | "mint" | "outline" }[] = [
  { plan: free, tone: "subtle" },
  { plan: pro, tone: "mint" },
  { plan: team, tone: "outline" },
];

/** The three plans in brief. /pricing has the full lists and the buttons to buy. */
export function PlanStrip() {
  const open = salesOpen();
  return (
    <ul className="grid gap-4 md:grid-cols-3 lg:gap-6">
      {CARDS.map(({ plan, tone }) => (
        <li key={plan.key}>
          <Panel
            aria-labelledby={`landing-plan-${plan.key}`}
            className="flex h-full flex-col gap-4 rounded-xl p-5 md:p-6"
          >
            <div className="flex items-center justify-between gap-4 md:block">
              <h3 id={`landing-plan-${plan.key}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Pill tone={tone} className="font-bold">{plan.name}</Pill>
                {plan.price > 0 && !open && <span className="text-body-sm text-muted">Coming soon</span>}
              </h3>
              <p className="flex items-baseline gap-2 md:mt-3">
                <span className="font-display text-h1">${plan.price}</span>
                <span className="text-muted">/ month</span>
              </p>
            </div>
            <p>
              <strong>{plan.generations}</strong> generations a month{plan.people > 1 && ", shared"}
              <br />
              <strong>{plan.variations}</strong> variations per prompt
            </p>
          </Panel>
        </li>
      ))}
    </ul>
  );
}
