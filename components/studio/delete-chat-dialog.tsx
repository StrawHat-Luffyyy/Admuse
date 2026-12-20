"use client";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { RemoveChat } from "@/components/studio/chat-list";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ListedChat } from "@/lib/data/types";

type DeleteChatDialogProps = { chat: ListedChat; isOpen: boolean; remove: RemoveChat; onClose: () => void };

export function DeleteChatDialog({ chat, isOpen, remove, onClose }: DeleteChatDialogProps) {
  const [error, setError] = useState<string>();
  const [deleting, startDelete] = useTransition();

  function confirm() {
    setError(undefined);
    startDelete(async () => {
      try {
        const result = await remove(chat.id, isOpen);
        if (result.error) return setError(result.error);
        onClose();
      } catch (error) {
        // Deleting the open chat redirects, which arrives here as an error for Next to handle.
        if (isRedirectError(error)) onClose();
        unstable_rethrow(error);
        setError("That didn't go through. Try again.");
      }
    });
  }

  return (
    <Dialog title="Delete this chat?" onClose={onClose} locked={deleting}>
      <p className="text-body-sm text-muted">
        <strong className="font-medium break-words text-ink">{chat.title}</strong>, its photo and all its ads will be gone for good. The generations it used don&apos;t come back.
      </p>
      {error && (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={deleting} autoFocus>
          Cancel
        </Button>
        <Button variant="danger" onClick={confirm} loading={deleting}>
          Delete chat
        </Button>
      </div>
    </Dialog>
  );
}
