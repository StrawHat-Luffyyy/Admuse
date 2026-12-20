import Image, { type StaticImageData } from "next/image";
import { cn } from "@/lib/cn";

type ImageTileProps = {
  src: StaticImageData | string;
  alt: string;
  /** Size hint for the browser, as in next/image. */
  sizes?: string;
  priority?: boolean;
  /** Serve the file as is, for local previews (blob: URLs) the optimizer can't read. */
  unoptimized?: boolean;
  onLoad?: () => void;
  onError?: () => void;
  className?: string;
};

// Signed for one size, and private: the optimizer would keep its own public copy.
function isSigned(src: ImageTileProps["src"]): boolean {
  return typeof src === "string" && src.startsWith("https://res.cloudinary.com/");
}

/** A rounded photo that fills its box. Give it a size or aspect with className. */
export function ImageTile({ src, alt, sizes = "200px", priority, unoptimized, onLoad, onError, className }: ImageTileProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-md bg-subtle", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={unoptimized ?? isSigned(src)} onLoad={onLoad} onError={onError} className="object-cover" />
    </div>
  );
}
