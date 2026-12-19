import { Eraser, Image as ImageIcon, Pencil, Sparkles, type LucideIcon } from "lucide-react";
import type { PillAction } from "@/lib/data/types";

type Mode = {
  icon: LucideIcon;
  /** The pill, and the label on the message it makes. */
  label: string;
  /** The yellow button while this mode is on. */
  submit: string;
  placeholder: string;
  /** Before the version's name, above the field. */
  doing: string;
};

/** What the prompt field does. Generate is the mode when no pill is pressed. */
export const MODES: Record<PillAction, Mode> = {
  generate: { icon: Sparkles, label: "Generate", submit: "Generate", placeholder: "Describe another ad…", doing: "" },
  edit: { icon: Pencil, label: "Edit", submit: "Make edit", placeholder: "Describe your next edit…", doing: "Editing" },
  background: {
    icon: ImageIcon,
    label: "Background",
    submit: "Replace it",
    placeholder: "Describe the new background…",
    doing: "New background for",
  },
  remove: { icon: Eraser, label: "Remove", submit: "Remove it", placeholder: "What should go? For example, the cup", doing: "Removing from" },
};

export const EDIT_MODES = ["edit", "background", "remove"] as const;

/** For use inside a sentence. */
export function versionName(number: number): string {
  return number === 1 ? "the original" : `version ${number}`;
}
