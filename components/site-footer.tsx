import Link from "next/link";
import { Barcode } from "@/components/ui/barcode";

const LINK = "flex h-11 items-center rounded-full px-2 underline-offset-4 hover:underline focus-visible:shadow-glow-teal focus-visible:outline-none";

/** The footer of the public pages. page is the name after "AdMuse /". */
export function SiteFooter({ page }: { page: string }) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-b-xl border-hairline border-t-0 border-line/60 px-4 py-5 sm:px-8">
      <Barcode className="h-5" />
      <nav aria-label="Footer" className="flex flex-wrap gap-x-4 font-display text-label uppercase">
        <Link href="/pricing" className={LINK}>Pricing</Link>
        <Link href="/privacy" className={LINK}>Privacy</Link>
        <Link href="/terms" className={LINK}>Terms</Link>
      </nav>
      <p className="flex items-center gap-4 font-display text-label text-muted uppercase">
        AdMuse / {page}
        <span aria-hidden className="flex gap-1.5">
          <span className="size-2.5 bg-muted" />
          <span className="size-2.5 bg-muted" />
          <span className="size-2.5 bg-muted" />
        </span>
      </p>
    </footer>
  );
}
