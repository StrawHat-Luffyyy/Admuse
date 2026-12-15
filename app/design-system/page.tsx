import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Avatar } from "@/components/avatar";
import avatar from "@/public/design-system/avatar.png";
import { Hero } from "./_components/hero";
import { Replica } from "./_components/replica";
import { States } from "./_components/states";

export const metadata: Metadata = {
  title: "Design system · AdMuse",
  robots: { index: false },
};

/**
 * Development only. Reproduces prompt-assets/admuse-design-system.png from the
 * real tokens and components, then shows every state. Production builds 404.
 */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto grid w-full max-w-350 gap-6 px-4 py-5 sm:px-6">
      {/* Sample values: the real header gets credits and the avatar from the signed in user. */}
      <AppHeader active="pricing" credits={240} account={<Avatar src={avatar} alt="Sample avatar" />} />
      <Hero />
      <Replica />
      <States />
    </main>
  );
}
