import { User } from "lucide-react";
import type { ReactNode } from "react";
import { LocalTime } from "@/components/studio/local-time";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/cn";
import type { MessageRole } from "@/lib/data/types";

type MessageBubbleProps = {
  role: MessageRole;
  text: string;
  createdAt?: string;
  /** Who wrote a prompt, "You" for the reader. Only in a team's chat. */
  sender?: string;
  /** A short line above the text, such as what an edit started from. */
  note?: string;
  /** Shown under the bubble, aligned with it: the variations. */
  children?: ReactNode;
};

/** "Ada Tester" becomes "AT". */
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return picked.map((word) => [...word][0] ?? "").join("").toUpperCase();
}

export function MessageBubble({ role, text, createdAt, sender, note, children }: MessageBubbleProps) {
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 sm:gap-x-4">
      <span
        className={cn(
          "mt-1 grid size-10 place-items-center rounded-full",
          role === "user" ? "bg-mint" : "border-hairline border-line/20 bg-surface",
        )}
      >
        {sender && sender !== "You" ? (
          <span aria-hidden className="font-display text-label">{initials(sender)}</span>
        ) : role === "user" ? (
          <User className="size-5" {...(sender ? { "aria-hidden": true } : { "aria-label": "You" })} />
        ) : (
          <Logo markOnly className="[&_svg]:h-3.5 sm:[&_svg]:h-3.5" />
        )}
      </span>
      <div className="rounded-lg border-hairline border-line/25 bg-surface px-4 py-3 sm:px-5">
        {sender && <p className="mb-1 truncate text-body-sm font-medium">{sender}</p>}
        {note && <p className="mb-1 font-display text-caption text-muted">{note}</p>}
        <p className="font-display text-body whitespace-pre-line">{text}</p>
        {createdAt && (
          <LocalTime iso={createdAt} className="mt-1 block text-right font-display text-caption text-muted" />
        )}
      </div>
      {children && <div className="col-start-2 mt-4">{children}</div>}
    </li>
  );
}
