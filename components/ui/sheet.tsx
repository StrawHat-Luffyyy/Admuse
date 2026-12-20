"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  /** Shown at the top and used as the dialog's name. */
  title: string;
  /** "left" slides in a drawer; "full" covers the screen. */
  side?: "left" | "full";
  children: ReactNode;
  className?: string;
};

/**
 * A modal panel on a native <dialog>: focus stays inside, Esc and a click on
 * the backdrop close it.
 */
export function Sheet({ open, onClose, title, side = "left", children, className }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={(event) => {
        // React also sends it the close of a dialog opened inside this one.
        if (event.target === event.currentTarget) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "m-0 max-h-none max-w-none bg-cream p-0 text-ink backdrop:bg-ink/40",
        side === "left" ? "h-dvh w-80 max-w-[85vw]" : "h-dvh w-dvw",
        className,
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 px-4 pt-4 pb-2">
          <h2 className="font-display text-nav uppercase">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
