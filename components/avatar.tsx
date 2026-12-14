import Image, { type StaticImageData } from "next/image";
import { cn } from "@/lib/cn";

type AvatarProps = {
  src: StaticImageData | string;
  alt: string;
  size?: "sm" | "md";
  className?: string;
};

export function Avatar({ src, alt, size = "md", className }: AvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-block shrink-0 overflow-hidden rounded-full bg-subtle",
        size === "md" ? "size-13" : "size-9",
        className,
      )}
    >
      <Image src={src} alt={alt} fill sizes="52px" className="object-cover" />
    </span>
  );
}
