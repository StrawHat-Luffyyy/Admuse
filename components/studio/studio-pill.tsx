import { Zap } from "lucide-react";
import { Pill } from "@/components/ui/pill";

/** The label at the top of every conversation. */
export function StudioPill() {
  return (
    <Pill tone="subtle" icon={Zap} className="self-start [&_svg]:fill-teal [&_svg]:text-teal">
      AI product ad generator
    </Pill>
  );
}
