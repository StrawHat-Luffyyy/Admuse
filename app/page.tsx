import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { PlanStrip } from "@/components/landing/plan-strip";
import { Scenes } from "@/components/landing/scenes";
import { Sizes } from "@/components/landing/sizes";
import { Barcode } from "@/components/ui/barcode";
import { buttonVariants } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { ImageTile } from "@/components/ui/image-tile";
import { Pill } from "@/components/ui/pill";
import { cn } from "@/lib/cn";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = {
  title: "AdMuse · One photo, many ads",
  description: "Upload a product photo and say what you want. AdMuse makes the ad, and you change it by chatting.",
  alternates: { canonical: "/" },
};

const BUTTON = "h-12 px-8 text-body max-sm:w-full";
const HEADING = "font-display text-section uppercase lg:text-h1";
/** Lines unframed sections up with the inside of the framed ones. */
const SECTION = "px-1 sm:px-6 lg:px-8";
const FOOTER_LINK = "flex h-11 items-center rounded-full px-2 underline-offset-4 hover:underline focus-visible:shadow-glow-teal focus-visible:outline-none";

function StartFree() {
  return (
    <Link href="/sign-up" className={cn(buttonVariants({ variant: "action" }), BUTTON)}>
      Start free
    </Link>
  );
}

/** The photo, the ad made from it, and the prompt in between. */
function HeroPictures() {
  return (
    <figure className="relative mx-auto w-full max-w-140 pl-4 sm:pl-8">
      <span aria-hidden className="glow-streak pointer-events-none absolute top-40 -left-28 h-8 w-72 -rotate-50 max-sm:hidden" />
      <ImageTile
        src="/landing/ad.webp"
        alt="An ad made by AdMuse: black headphones on dark marble, with a night city behind them"
        sizes="(min-width: 640px) 530px, 100vw"
        priority
        className="aspect-square rounded-xl"
      />
      <div className="relative -mt-14 -ml-4 flex items-start gap-3 sm:-mt-20 sm:-ml-8 sm:gap-4">
        <div className="relative w-32 shrink-0 sm:w-45">
          <ImageTile
            src="/landing/product.webp"
            alt="The product photo it was made from: the same headphones on a plain gray background"
            sizes="180px"
            priority
            className="aspect-4/3 rounded-lg border-4 border-cream"
          />
          <Pill size="sm" className="absolute -top-3 left-3">Your photo</Pill>
        </div>
        <figcaption className="mt-17 min-w-0 flex-1 rounded-lg border-hairline border-line/25 bg-surface px-4 py-3 font-display text-body-sm sm:mt-24 sm:text-body">
          <span className="sr-only">The prompt: </span>
          Late night city apartment, moody blue light, premium feel
        </figcaption>
      </div>
    </figure>
  );
}

// The same for everyone and built once: no session, no query. proxy.ts sends
// signed in people to /studio before they get here.
export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-3 sm:p-4 lg:gap-8 lg:p-6">
      <AppHeader visitor className="shrink-0" />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-16 lg:gap-24">
        <CornerFrame className="grid items-center gap-12 overflow-clip px-4 py-8 sm:p-6 lg:grid-cols-2 lg:p-8">
          <div>
            <Pill tone="mint" className="h-10 px-5">AI product ad generator</Pill>
            <h1 className="mt-6 font-display text-h1 uppercase lg:text-title">
              One photo. <br />
              Many ads.
            </h1>
            <p className="mt-4 max-w-md">
              Upload a product photo and say what you want. AdMuse makes the ad, and you change it by chatting.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <StartFree />
              <Link href="/pricing" className={cn(buttonVariants({ variant: "secondary" }), BUTTON)}>
                See plans
              </Link>
            </div>
            <p className="mt-4 text-body-sm text-muted">
              {PLANS.free.generations} generations a month on Free. No card needed.
            </p>
          </div>
          <HeroPictures />
        </CornerFrame>

        <section aria-labelledby="scenes-heading" className={cn(SECTION, "grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-8")}>
          <div>
            <h2 id="scenes-heading" className={HEADING}>
              Same headphones. <br />
              Four prompts.
            </h2>
            <p className="mt-4 max-w-lg">Real AdMuse images, all from the photo above. Pick a prompt.</p>
          </div>
          <Scenes />
        </section>

        <section aria-labelledby="sizes-heading" className={SECTION}>
          <h2 id="sizes-heading" className={HEADING}>Ready to post</h2>
          <p className="mt-4 mb-8 max-w-xl">
            Add a headline and pick a size. 1:1 and 4:5 are free. For 16:9, AI paints more of the scene on both sides,
            which uses 1 generation.
          </p>
          <Sizes />
        </section>

        <section aria-labelledby="plans-heading" className={SECTION}>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 id="plans-heading" className={HEADING}>Start free, grow later</h2>
            <Link href="/pricing" className={cn(buttonVariants({ variant: "secondary" }), "h-11")}>
              Compare plans
            </Link>
          </div>
          <PlanStrip />
        </section>

        <CornerFrame className="flex flex-col items-center gap-8 px-4 py-14 text-center lg:py-20">
          <h2 className={HEADING}>What are you selling?</h2>
          <StartFree />
        </CornerFrame>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-b-xl border-hairline border-t-0 border-line/60 px-4 py-5 sm:px-8">
        <Barcode className="h-5" />
        <nav aria-label="Footer" className="flex gap-4 font-display text-label uppercase">
          <Link href="/pricing" className={FOOTER_LINK}>Pricing</Link>
          <Link href="/sign-in" className={FOOTER_LINK}>Sign in</Link>
        </nav>
        <p className="flex items-center gap-4 font-display text-label text-muted uppercase">
          AdMuse / Home
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 bg-muted" />
            <span className="size-2.5 bg-muted" />
            <span className="size-2.5 bg-muted" />
          </span>
        </p>
      </footer>
    </div>
  );
}
