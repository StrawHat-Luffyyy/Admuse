"use client";

import { useState } from "react";
import { VariationTile } from "@/components/studio/variation-tile";
import { VersionStrip } from "@/components/studio/version-strip";
import type { Variation } from "@/lib/data/types";

const DONE = { src: "/sample/perfume-ad.webp", alt: "Perfume ad", width: 1122, height: 1402 };

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="font-display text-caption text-muted uppercase">{label}</span>
      {children}
    </div>
  );
}

const VERSIONS: Variation[] = [
  { id: "v1", status: "succeeded", image: DONE, version: { rootId: "v1", number: 1 } },
  { id: "v2", status: "succeeded", image: DONE, version: { rootId: "v1", number: 2, from: 1 } },
  { id: "v3", status: "succeeded", image: DONE, version: { rootId: "v1", number: 3, from: 1 } },
];

/** One ad's versions. The third was made after going back to the original. */
export function VersionDemo() {
  const [selectedId, setSelectedId] = useState("v3");
  return <VersionStrip versions={VERSIONS} selectedId={selectedId} onSelect={setSelectedId} />;
}

/** The four states of an ad, as the studio shows them. */
export function VariationDemo() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <Labeled label="Waiting"><VariationTile variation={{ id: "w", status: "queued" }} index={1} className="aspect-square w-full" /></Labeled>
      <Labeled label="Generating"><VariationTile variation={{ id: "g", status: "running" }} index={2} className="aspect-square w-full" /></Labeled>
      <Labeled label="Done, selected">
        <VariationTile variation={{ id: "d", status: "succeeded", image: DONE }} index={3} selected onSelect={() => {}} className="aspect-square w-full" />
      </Labeled>
      <Labeled label="Failed"><VariationTile variation={{ id: "f", status: "failed" }} index={4} onRetry={() => {}} className="aspect-square w-full" /></Labeled>
    </div>
  );
}
