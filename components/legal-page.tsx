import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { SiteFooter } from "@/components/site-footer";
import { CornerFrame } from "@/components/ui/corner-frame";
import { LEGAL_UPDATED } from "@/lib/site";

/** The privacy policy and the terms: static, and the same for everyone. */
export function LegalPage({ title, intro, page, children }: { title: string; intro: ReactNode; page: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-3 sm:p-4 lg:gap-8 lg:p-6">
      <AppHeader visitor className="shrink-0" />
      <main className="mx-auto w-full max-w-7xl flex-1">
        <CornerFrame className="px-4 py-8 sm:p-10 lg:p-14">
          <article className="mx-auto max-w-2xl">
            <h1 className="font-display text-h1 uppercase">{title}</h1>
            <p className="mt-4 text-body-sm text-muted">Last updated {LEGAL_UPDATED}</p>
            <div className="mt-6">{intro}</div>
            {children}
          </article>
        </CornerFrame>
      </main>
      <SiteFooter page={page} />
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 flex flex-col gap-4 [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">
      <h2 className="font-display text-h2">{title}</h2>
      {children}
    </section>
  );
}
