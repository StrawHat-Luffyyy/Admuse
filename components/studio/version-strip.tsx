import { useEffect, useRef } from "react";
import { VariationTile } from "@/components/studio/variation-tile";
import { versionName } from "@/components/studio/modes";
import type { Variation } from "@/lib/data/types";

type VersionStripProps = {
  /** Every finished version of one ad, oldest first. */
  versions: Variation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** One ad's versions. Picking one shows it, and the next edit starts from it. */
export function VersionStrip({ versions, selectedId, onSelect }: VersionStripProps) {
  const selectedRef = useRef<HTMLDivElement>(null);
  const selected = versions.find((version) => version.id === selectedId)?.version;
  // Versions usually follow one another, so only say it when one went back.
  const branchedFrom = selected?.from !== undefined && selected.from !== selected.number - 1 ? selected.from : undefined;

  // Brings the selected version into the strip's view. scrollIntoView would move the page too.
  useEffect(() => {
    const strip = selectedRef.current?.parentElement;
    if (!selectedRef.current || !strip) return;
    const tile = selectedRef.current.getBoundingClientRect();
    const view = strip.getBoundingClientRect();
    if (tile.left < view.left) strip.scrollLeft += tile.left - view.left;
    else if (tile.right > view.right) strip.scrollLeft += tile.right - view.right;
  }, [selectedId, versions.length]);

  return (
    <div className="grid shrink-0 gap-2 pr-7 max-sm:pr-0">
      <div role="group" aria-label="Versions" className="flex gap-3 overflow-x-auto pt-1 pb-2">
        {versions.map(({ id, version, ...rest }) => {
          const label = version!.number === 1 ? "Original" : `Version ${version!.number}`;
          return (
            <div key={id} ref={id === selectedId ? selectedRef : undefined} className="grid w-20 shrink-0 gap-1 text-center">
              <VariationTile
                variation={{ id, version, ...rest }}
                index={version!.number}
                name={label}
                selected={id === selectedId}
                onSelect={() => onSelect(id)}
                sizes="80px"
                className="aspect-square w-full"
              />
              <span className="font-display text-caption text-muted" aria-hidden>
                {label}
              </span>
            </div>
          );
        })}
      </div>
      {branchedFrom !== undefined && <p className="text-caption text-muted">Made from {versionName(branchedFrom)}.</p>}
    </div>
  );
}
