import Image, { type StaticImageData } from "next/image";
import { Suspense, type ReactNode } from "react";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

type AuthShellProps = {
  /** Where the photo sits: sign-in has it on the right, sign-up on the left. */
  photoSide: "left" | "right";
  eyebrow: string;
  title: string;
  subtitle: string;
  photo: { src: StaticImageData | string; alt: string };
  caption: string;
  /** Clerk's <SignIn /> or <SignUp />. */
  children: ReactNode;
};

function FormFallback() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-14 rounded-full" />
      <Skeleton className="h-14 rounded-full" />
      <Skeleton className="h-14 rounded-full" />
      <Skeleton className="h-13 rounded-full" />
    </div>
  );
}

/**
 * The sign-in and sign-up layout: a heading and Clerk's form in one column,
 * a product ad in the other, framed by corner brackets. Below lg the photo
 * is hidden and the form takes the whole frame.
 */
export function AuthShell({ photoSide, eyebrow, title, subtitle, photo, caption, children }: AuthShellProps) {
  const form = (
    <div className="relative flex flex-col justify-center overflow-hidden px-5 py-10 sm:px-10 lg:px-12 lg:py-12">
      {/* The faint arc and stroke behind the form, from the design. */}
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 -left-40 size-[38rem] -translate-y-1/2 rounded-full border-hairline border-line/10"
      />
      <span aria-hidden className="pointer-events-none absolute top-24 right-10 h-px w-40 -rotate-40 bg-line/15" />
      <div className="relative mx-auto w-full max-w-xl">
        <Pill tone="mint" className="h-11 px-5 text-body">
          {eyebrow}
        </Pill>
        <h1 className="mt-5 font-display text-h1 lg:text-title">{title}</h1>
        <p className="mt-3 mb-8 font-display text-nav text-muted">{subtitle}</p>
        {/* Clerk's form reads the URL, so under Cache Components it streams in
            behind this fallback while the frame and heading prerender. */}
        <Suspense fallback={<FormFallback />}>{children}</Suspense>
      </div>
    </div>
  );

  const hero = (
    <div className="relative h-full">
      <div className="relative h-full min-h-144 overflow-hidden rounded-xl bg-mint">
        <Image src={photo.src} alt={photo.alt} fill priority sizes="(min-width: 1024px) 45vw, 0px" className="object-cover" />
        <div className="absolute top-[7%] right-[6%] w-[36%] rounded-lg border-hairline border-surface/80 bg-surface/55 px-6 pt-5 pb-4 backdrop-blur-sm">
          <p className="font-display text-nav">{caption}</p>
          <span aria-hidden className="mt-3 block h-1 w-20 rounded-full bg-teal" />
        </div>
      </div>
    </div>
  );

  const [first, second] = photoSide === "left" ? [hero, form] : [form, hero];

  return (
    <CornerFrame className="mx-auto grid w-full max-w-7xl lg:grid-cols-2">
      {/* The inner frame always wraps the left column, as in both designs. */}
      <CornerFrame className={cn(photoSide === "left" && "p-4 max-lg:hidden")}>{first}</CornerFrame>
      <div className={cn(photoSide === "right" && "p-4 max-lg:hidden")}>{second}</div>
    </CornerFrame>
  );
}
