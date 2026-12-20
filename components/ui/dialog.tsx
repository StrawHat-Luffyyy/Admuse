"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type DialogProps = {
  onClose: () => void;
  title: string;
  /** While something is being saved: Esc and the backdrop do nothing. */
  locked?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * A small window in the middle of the screen, for a question. Render it only while
 * it is open. A native <dialog>, so focus stays inside and returns when it closes.
 */
export function Dialog({ onClose, title, locked = false, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect, so it closes while still on the page: only then does focus go back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !locked) onClose();
      }}
      className={cn("m-auto w-full max-w-md rounded-lg bg-cream p-0 text-ink shadow-panel backdrop:bg-ink/40 max-sm:max-w-[calc(100vw-2rem)]", className)}
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="font-display text-h2">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
