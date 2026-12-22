import { ImageTile } from "@/components/ui/image-tile";
import { Pill } from "@/components/ui/pill";
import type { AspectRatio } from "@/lib/aspect";
import { cn } from "@/lib/cn";

// Each width grows by its own ratio, so the four share one height side by side.
const SIZES: { ratio: AspectRatio; src: string; shape: string; width: string; sizes: string }[] = [
  { ratio: "1:1", src: "/landing/size-1x1.webp", shape: "aspect-square", width: "md:flex-[1]", sizes: "(min-width: 768px) 24vw, 100vw" },
  { ratio: "4:5", src: "/landing/size-4x5.webp", shape: "aspect-4/5", width: "md:flex-[0.8]", sizes: "(min-width: 768px) 19vw, 100vw" },
  { ratio: "16:9", src: "/landing/size-16x9.webp", shape: "aspect-video", width: "md:flex-[1.7778]", sizes: "(min-width: 768px) 43vw, 100vw" },
  // On phones it is narrower than the screen, or it would fill all of it.
  { ratio: "9:16", src: "/landing/size-9x16.webp", shape: "aspect-[9/16]", width: "max-w-64 md:max-w-none md:flex-[0.5625]", sizes: "(min-width: 768px) 14vw, 16rem" },
];

/** One ad at the four sizes, with a headline the app drew. */
export function Sizes() {
  return (
    <ul className="flex flex-col gap-6 md:flex-row md:gap-4 lg:gap-6">
      {SIZES.map(({ ratio, src, shape, width, sizes }) => (
        <li key={ratio} className={cn("min-w-0", width)}>
          <figure>
            <ImageTile
              src={src}
              alt={`The headphones ad at ${ratio} with the headline "Hear every detail"`}
              sizes={sizes}
              className={cn("rounded-lg", shape)}
            />
            <figcaption className="mt-3">
              <Pill>{ratio}</Pill>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
