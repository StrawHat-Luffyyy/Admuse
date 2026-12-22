"use client";

import { Plus, SendHorizontal } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { useRef, type KeyboardEvent, type Ref } from "react";
import { Textarea } from "@/components/ui/textarea";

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
  inputRef?: Ref<HTMLTextAreaElement>;
};

/**
 * The prompt field with + and send. Enter sends, and Shift+Enter adds a line. Lives inside the caller's <form>, so the
 * action row's buttons below submit the same form.
 */
export function Composer({ placeholder, mode, onAttach, prompt, onPromptChange, disabled, canSend = true, error, inputRef }: ComposerProps) {
  const sendRef = useRef<HTMLButtonElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    // This Enter picks a word in an input method, such as Japanese. Safari ends the word first and only tells by 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (canSend && !disabled) sendRef.current?.form?.requestSubmit(sendRef.current);
  }

  return (
    <div className="grid gap-2">
      <Textarea
        ref={inputRef}
        name="prompt"
        value={prompt}
        placeholder={placeholder}
        aria-label="Prompt"
        maxLength={500}
        autoComplete="off"
        enterKeyHint="send"
        disabled={disabled}
        error={error}
        onChange={(event) => onPromptChange?.(event.target.value)}
        onKeyDown={onKeyDown}
        className="border-line/70 font-display"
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
            ref={sendRef}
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
