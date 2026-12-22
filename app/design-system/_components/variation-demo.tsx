"use client";

import { Fragment, useState } from "react";
import { AdIdeas } from "@/components/studio/ad-ideas";
import { ExtendFrame } from "@/components/studio/extend-frame";
import { HeadlineForm } from "@/components/studio/headline-form";
import { UpscaleRow } from "@/components/studio/upscale-row";
import { VariationTile } from "@/components/studio/variation-tile";
import { VersionStrip } from "@/components/studio/version-strip";
import { Textarea } from "@/components/ui/textarea";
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

const nothing = async () => ({});

const FRAME_LIMIT = { "16:9": undefined, "9:16": "max-w-48" };

const NOW = { width: 1024, height: 1024 };
const LARGE = { width: 4096, height: 4096 };

/** The row above Download, in every state. */
export function UpscaleDemo() {
  return (
    <div className="grid w-full max-w-md gap-6">
      <Labeled label="Not upscaled"><UpscaleRow view={{ status: "missing", now: NOW, to: LARGE }} onUpscale={nothing} /></Labeled>
      <Labeled label="Working"><UpscaleRow view={{ status: "running", now: NOW, jobId: "demo" }} onUpscale={nothing} /></Labeled>
      <Labeled label="Failed"><UpscaleRow view={{ status: "failed", now: NOW, to: LARGE, error: "This one took too long." }} onUpscale={nothing} /></Labeled>
      <Labeled label="Done"><UpscaleRow view={{ status: "ready", now: LARGE }} onUpscale={nothing} /></Labeled>
      <Labeled label="On Free"><UpscaleRow view={{ status: "missing", now: { width: 720, height: 720 }, to: LARGE }} canUpgrade /></Labeled>
    </div>
  );
}

/** The headline field, and 16:9 and 9:16 before their pictures exist. */
export function PreviewDemo() {
  return (
    <div className="grid w-full gap-6">
      <Labeled label="Headline"><HeadlineForm saved="Morning in a cup" onSave={nothing} /></Labeled>
      <div className="grid gap-6 sm:grid-cols-3">
        {(["16:9", "9:16"] as const).map((ratio) => (
          <Fragment key={ratio}>
            <ExtendFrame ratio={ratio} image={DONE} view={{ status: "missing" }} onExtend={nothing} className={FRAME_LIMIT[ratio]} />
            <ExtendFrame ratio={ratio} image={DONE} view={{ status: "running", jobId: "r" }} className={FRAME_LIMIT[ratio]} />
            <ExtendFrame ratio={ratio} image={DONE} view={{ status: "failed", error: "This one took too long." }} onExtend={nothing} className={FRAME_LIMIT[ratio]} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** The new chat's ideas, with the field they fill. */
export function IdeasDemo() {
  const [prompt, setPrompt] = useState("");
  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-3">
      <AdIdeas prompt={prompt} onPick={setPrompt} />
      <Textarea aria-label="Prompt for the ideas" placeholder="Describe your ad…" value={prompt} onChange={(event) => setPrompt(event.target.value)} />
    </div>
  );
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
