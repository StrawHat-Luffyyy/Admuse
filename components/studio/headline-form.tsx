"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";
import { HEADLINE_MAX, parseHeadline } from "@/lib/headline";

type HeadlineFormProps = {
  /** The saved headline. Key the form by the ad and this, so it starts again when either changes. */
  saved: string;
  /** Saves the text. Empty takes the headline off. */
  onSave: (text: string) => Promise<ActionState>;
};

/** The words drawn on the ad. Each save draws the picture again, so it saves on a press and not while typing. */
export function HeadlineForm({ saved, onSave }: HeadlineFormProps) {
  const [text, setText] = useState(saved);
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();

  function save(next: string) {
    const result = parseHeadline(next);
    setError("error" in result ? result.error : undefined);
    if ("error" in result || result.headline === saved) return;
    startSaving(async () => {
      try {
        setError((await onSave(result.headline)).error);
      } catch (failure) {
        unstable_rethrow(failure);
        setError("That didn't go through. Try again.");
      }
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(text);
      }}
      className="flex shrink-0 flex-wrap items-start gap-2 pr-7 max-sm:pr-0"
    >
      <div className="min-w-48 flex-1">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Headline"
          placeholder="Headline for this ad"
          maxLength={HEADLINE_MAX}
          autoComplete="off"
          disabled={saving}
          error={error}
        />
      </div>
      <Button type="submit" variant="ghost" loading={saving} disabled={text.trim() === saved} className="px-4">
        Save
      </Button>
      {saved && (
        <Button variant="secondary" onClick={() => save("")} disabled={saving} className="px-4">
          Remove
        </Button>
      )}
    </form>
  );
}
