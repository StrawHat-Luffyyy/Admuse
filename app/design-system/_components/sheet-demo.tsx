"use client";

import { PanelLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

/** Opens each Sheet side, so Esc, backdrop click and focus can be tried. */
export function SheetDemo() {
  const [side, setSide] = useState<"left" | "full" | null>(null);
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" icon={PanelLeft} onClick={() => setSide("left")}>Open left</Button>
      <Button variant="secondary" onClick={() => setSide("full")}>Open full</Button>
      <Sheet open={side !== null} onClose={() => setSide(null)} title={side === "full" ? "Full sheet" : "Left sheet"} side={side ?? "left"}>
        <p className="px-4 text-body-sm text-muted">Esc or a click outside closes it.</p>
      </Sheet>
    </div>
  );
}
