"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** Opens a Dialog, so Esc, backdrop click and focus can be tried. */
export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Open dialog</Button>
      {open && (
        <Dialog title="Delete this?" onClose={() => setOpen(false)}>
          <p className="text-body-sm text-muted">Esc or a click outside closes it.</p>
          <div className="mt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)} autoFocus>Cancel</Button>
            <Button variant="danger" onClick={() => setOpen(false)}>Delete</Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
