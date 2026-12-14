"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { Input, type InputProps } from "@/components/ui/input";

export function PasswordInput(props: Omit<InputProps, "type" | "icon" | "trailing">) {
  const [visible, setVisible] = useState(false);
  const EyeIcon = visible ? EyeOff : Eye;

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      icon={Lock}
      className="tracking-widest placeholder:tracking-normal"
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          disabled={props.disabled}
          className="grid size-8 place-items-center rounded-full text-ink transition-colors hover:bg-subtle focus-visible:shadow-glow-teal focus-visible:outline-none disabled:opacity-50"
        >
          <EyeIcon className="size-5" aria-hidden />
        </button>
      }
    />
  );
}
