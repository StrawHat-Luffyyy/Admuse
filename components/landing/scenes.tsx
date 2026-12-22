"use client";

import Image from "next/image";
import { useState } from "react";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cn } from "@/lib/cn";

// Real AdMuse images. Each prompt is the one that made its picture.
const SCENES = [
  {
    src: "/landing/scene-night.webp",
    action: "Generate",
    prompt: "Late night city apartment, moody blue light, premium feel",
    alt: "Black headphones on a dark table at night, with a lamp, a plant, a mug and city windows behind them",
  },
  {
    src: "/landing/scene-lamp.webp",
    action: "Edit",
    prompt: "Turn on the desk lamp so it gives a warm golden glow from the left",
    alt: "The same headphones and room, now with warm golden lamp light falling on the table from the left",
  },
  {
    src: "/landing/scene-no-mug.webp",
    action: "Remove",
    prompt: "The mug",
    alt: "The same lamp-lit scene, with the mug gone from the table",
  },
  {
    src: "/landing/scene-marble.webp",
    action: "Background",
    prompt: "A bright sunlit white marble table, soft shadows",
    alt: "The same headphones on a bright white marble table in front of a marble wall",
  },
];

/**
 * Pick a prompt and the scene around the product changes. The first scene is in
 * the HTML, so the section reads whole without JavaScript. Two grid children:
 * the parent puts the picture beside the prompts, or above them on phones.
 */
export function Scenes() {
  const [chosen, setChosen] = useState(0);

  return (
    <>
      <CornerFrame className="w-full max-w-160 self-start p-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
        <div className="relative aspect-square overflow-hidden rounded-xl bg-subtle">
          {SCENES.map(({ src, alt }, i) => (
            <Image
              key={src}
              src={src}
              alt={i === chosen ? alt : ""}
              aria-hidden={i !== chosen}
              fill
              sizes="(min-width: 1024px) 616px, 100vw"
              // The new scene fades in over the old one, which stays solid until then, so the product never dims.
              className={cn(
                "object-cover transition-opacity motion-reduce:transition-none",
                i === chosen ? "z-10 opacity-100 duration-300" : "opacity-0 delay-300 duration-0",
              )}
            />
          ))}
        </div>
      </CornerFrame>

      <fieldset className="grid min-w-0 content-start gap-3">
        <legend className="sr-only">Pick a prompt</legend>
        {SCENES.map(({ src, action, prompt }, i) => (
          <label
            key={src}
            className="cursor-pointer rounded-lg border-hairline border-line/25 bg-surface px-5 py-4 transition-colors duration-150 hover:border-line/60 has-checked:border-ink has-checked:bg-mint has-focus-visible:shadow-glow-teal"
          >
            <input
              type="radio"
              name="scene"
              value={action}
              checked={i === chosen}
              onChange={() => setChosen(i)}
              className="sr-only"
            />
            <span className="block font-display text-label uppercase">{action}</span>
            <span className="mt-2 block font-display text-body text-pretty">{prompt}</span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
