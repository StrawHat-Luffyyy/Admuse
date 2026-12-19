"use client";

import { Plus, SendHorizontal } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";

type ComposerProps = {
  placeholder: string;
  /** Sent with the send button (and Enter) as the form's "mode". */
  mode: string;
  /** Turns the + into a "choose a photo" button. Hidden when not given. */
  onAttach?: () => void;
  /** Controls the field, so a failed send keeps the text. */
  prompt?: string;
  onPromptChange?: (value: string) => void;
  disabled?: boolean;
  /** False keeps the field usable but blocks sending (and Enter). */
  canSend?: boolean;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** Shown above the field, such as the "Editing" pill. */
  above?: ReactNode;
};

/**
 * The prompt field with + and send. Lives inside the caller's <form>, so the
 * action row's buttons below submit the same form.
 */
export function Composer({ placeholder, mode, onAttach, prompt, onPromptChange, disabled, canSend = true, error, inputRef, above }: ComposerProps) {
  return (
    <div className="grid gap-2">
      {above}
      <Input
        ref={inputRef}
        name="prompt"
        value={prompt}
        shape="pill"
        placeholder={placeholder}
        aria-label="Prompt"
        maxLength={500}
        autoComplete="off"
        disabled={disabled}
        error={error}
        onChange={(event) => onPromptChange?.(event.target.value)}
        className="border-line/70 font-display text-body"
        leading={
          onAttach ? (
            <IconButton icon={Plus} label="Add a product photo" onClick={onAttach} className="size-9 rounded-full border-0 bg-transparent" />
          ) : (
            <span className="grid size-9 place-items-center text-muted" aria-hidden>
              <Plus className="size-5" />
            </span>
          )
        }
        trailing={
          <IconButton
            type="submit"
            name="mode"
            value={mode}
            icon={SendHorizontal}
            label="Send"
            disabled={disabled || !canSend}
            className="size-9 rounded-full border-0 bg-transparent"
          />
        }
      />
    </div>
  );
}
