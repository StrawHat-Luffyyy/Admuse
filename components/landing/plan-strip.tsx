import { Panel } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { PLANS, type Plan } from "@/lib/plans";

const { free, pro, team } = PLANS;

const CARDS: { plan: Plan; tone: "subtle" | "mint" | "outline" }[] = [
  { plan: free, tone: "subtle" },
  { plan: pro, tone: "mint" },
  { plan: team, tone: "outline" },
];

/** The three plans in brief. /pricing has the full lists and the buttons to buy. */
export function PlanStrip() {
  return (
    <ul className="grid gap-4 md:grid-cols-3 lg:gap-6">
      {CARDS.map(({ plan, tone }) => (
        <li key={plan.key}>
          <Panel
            aria-labelledby={`landing-plan-${plan.key}`}
            className="flex h-full items-center justify-between gap-4 rounded-xl p-5 md:flex-col md:items-start md:p-6"
          >
            <div>
              <h3 id={`landing-plan-${plan.key}`} className="flex">
                <Pill tone={tone} className="font-bold">{plan.name}</Pill>
              </h3>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-h1">${plan.price}</span>
                <span className="text-muted">/ month</span>
              </p>
            </div>
            <p className="text-right md:text-left">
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
