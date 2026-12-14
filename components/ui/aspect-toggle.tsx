"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

export type AspectRatio = "1:1" | "4:5" | "16:9";

const RATIOS: AspectRatio[] = ["1:1", "4:5", "16:9"];

type AspectToggleProps = {
  value?: AspectRatio;
  defaultValue?: AspectRatio;
  onChange?: (ratio: AspectRatio) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** A radio group of aspect ratios. Arrow keys move the selection, as in a native radio group. */
export function AspectToggle({
  value,
  defaultValue = "1:1",
  onChange,
  disabled = false,
  label = "Aspect ratio",
  className,
}: AspectToggleProps) {
  const [inner, setInner] = useState<AspectRatio>(defaultValue);
  const selected = value ?? inner;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function select(ratio: AspectRatio) {
    if (value === undefined) setInner(ratio);
    onChange?.(ratio);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + RATIOS.length) % RATIOS.length;
    select(RATIOS[next]);
    refs.current[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-3 gap-4", className)}>
      {RATIOS.map((ratio, index) => {
        const checked = ratio === selected;
        return (
          <button
            key={ratio}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            disabled={disabled}
            onClick={() => select(ratio)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "h-8 rounded-full border-hairline border-ink/15 bg-surface font-display text-label text-ink transition-colors duration-150 hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
              checked && "border-mint bg-mint hover:bg-mint",
            )}
          >
            {ratio}
          </button>
        );
      })}
    </div>
  );
}
