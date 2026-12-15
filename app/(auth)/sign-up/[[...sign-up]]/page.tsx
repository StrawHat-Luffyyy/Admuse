import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { authAppearance } from "@/lib/clerk-appearance";

export const metadata: Metadata = { title: "Create your account · AdMuse" };

export default function SignUpPage() {
  return (
    <AuthShell
      photoSide="left"
      eyebrow="Sign up"
      title="Create your AdMuse account"
      subtitle="Start creating polished product ads in minutes."
      photo={{ src: "/sample/headphone-ad.webp", alt: "Cream and mint headphones on water with white lilies" }}
      caption="Turn products into stunning ads"
    >
      <SignUp appearance={authAppearance} />
    </AuthShell>
  );
}
