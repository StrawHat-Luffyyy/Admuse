import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { authAppearance } from "@/lib/clerk-appearance";

export const metadata: Metadata = { title: "Sign in · AdMuse" };

export default function SignInPage() {
  return (
    <AuthShell
      photoSide="right"
      eyebrow="Sign in"
      title="Continue with AdMuse"
      subtitle="Sign in to create, edit, and generate product ads with AI."
      photo={{ src: "/sample/perfume-ad.webp", alt: "Lumière perfume on mint water with white lilies" }}
      caption="Turn your products into stunning ads with AI"
    >
      <SignIn appearance={authAppearance} />
    </AuthShell>
  );
}
