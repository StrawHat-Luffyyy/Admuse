import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { ImageTile } from "@/components/ui/image-tile";
import heroPhoto from "@/public/design-system/hero.png";

const SECTIONS = ["Components", "Tokens", "Patterns", "Guidelines"];

export function Hero() {
  return (
    <CornerFrame className="relative grid grid-cols-[minmax(0,1fr)] gap-6 overflow-hidden px-6 py-8 lg:h-65 lg:grid-cols-[1fr_27.75rem_16.5rem] lg:gap-0 lg:py-1.5 lg:pr-4 lg:pl-0">
      {/* Decoration: a faint circle, a hairline and two teal streaks */}
      <span aria-hidden className="pointer-events-none absolute top-[-1.5rem] left-6 size-84 rounded-full border border-ink/8 max-lg:hidden" />
      <span aria-hidden className="pointer-events-none absolute top-0 left-90 h-px w-130 origin-left rotate-[-28deg] bg-ink/8 max-lg:hidden" />
      <span aria-hidden className="glow-streak pointer-events-none absolute top-30 left-[-1.5rem] h-6 w-36 rotate-[-62deg]" />
      <span aria-hidden className="glow-streak pointer-events-none absolute top-16 left-118 h-5 w-32 rotate-[-55deg] max-lg:hidden" />

      <div className="relative flex flex-col justify-center lg:pl-28">
        <h1 className="font-display text-hero uppercase max-sm:text-h1">
          Design
          <br />
          System
        </h1>
        <p className="mt-5 font-display text-eyebrow uppercase max-sm:text-body-sm max-sm:tracking-widest">
          The visual language of AdMuse
        </p>
      </div>

      <ImageTile
        src={heroPhoto}
        alt="Portrait of a woman with red eye shadow behind a clear visor"
        sizes="(min-width: 1024px) 444px, 100vw"
        priority
        className="aspect-[444/245] rounded-xl lg:aspect-auto lg:h-full"
      />

      <div className="relative flex items-center lg:pl-16 lg:pr-12">
        <nav aria-label="Design system sections" className="w-full">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 font-display text-nav uppercase lg:flex-col lg:gap-y-3">
            {SECTIONS.map((section) => (
              <li key={section}>{section}</li>
            ))}
          </ul>
          <span aria-hidden className="mt-6 block h-1 w-20 rounded-full bg-teal max-lg:hidden" />
        </nav>
        <Barcode orientation="vertical" className="absolute top-8 right-2 h-44 w-5 max-lg:hidden" />
      </div>
    </CornerFrame>
  );
}
