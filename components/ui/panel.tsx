import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type PanelProps = Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  /** Smaller text after the title, as in "SPACING (8PT SYSTEM)". */
  note?: ReactNode;
};

/** A titled section container with a hairline border. */
export function Panel({ title, note, className, children, ...props }: PanelProps) {
  return (
    <section
      className={cn(
        "rounded-lg border-hairline border-line/60 bg-surface/60 px-6 pt-4 pb-6 shadow-panel",
        className,
      )}
      {...props}
    >
      {title && (
        <h2 className="mb-5 font-display text-section uppercase">
          {title}
          {note && <span className="ml-2 font-normal text-nav normal-case">{note}</span>}
        </h2>
      )}
      {children}
    </section>
  );
}
