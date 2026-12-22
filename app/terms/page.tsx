import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { PLANS } from "@/lib/plans";
import { OPERATOR } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms · AdMuse",
  description: "The rules for using AdMuse.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      page="Terms"
      title="Terms of use"
      intro={
        <p>
          These are the rules for using AdMuse, which is run by {OPERATOR.name} in {OPERATOR.country}. By making an account
          you agree to them.
        </p>
      }
    >
      <LegalSection title="This is a beta">
        <p>
          AdMuse is new. It may have mistakes, change, or be offline. We may limit how many ads are made in a day, and we may
          end the beta. If we do, we will tell you by email first, so that you can download your ads.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You must be 18 or older. Give a real email address, keep your password to yourself, and don&apos;t make several
          accounts to get around the limits.
        </p>
      </LegalSection>

      <LegalSection title="What it costs">
        <p>
          The Free plan costs nothing and includes {PLANS.free.generations} generations a month. A generation is one image made
          by AI. The other plans can&apos;t be bought yet, and nobody is charged without choosing a plan and paying for it.
        </p>
      </LegalSection>

      <LegalSection title="Your photos and ads">
        <ul>
          <li>Your photos stay yours. Upload only photos that you own or have permission to use.</li>
          <li>You let us and the companies in our <Link href="/privacy">privacy policy</Link> store and process them, only to provide AdMuse to you.</li>
          <li>We claim no rights to the ads you make. In some countries, images made by AI can&apos;t be protected by copyright.</li>
          <li>Other people may get similar ads from similar photos and prompts.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Check every ad before you use it">
        <p>
          AI makes mistakes. It can change a label, a shape or a color, or show something your product doesn&apos;t do. You are
          responsible for the ads you publish, and for following advertising law and the rules of the place you post them.
        </p>
      </LegalSection>

      <LegalSection title="What isn't allowed">
        <ul>
          <li>Anything illegal, sexual, hateful or violent, or that harms children.</li>
          <li>Ads that deceive people, or that sell illegal or dangerous products.</li>
          <li>Pictures of real people without their permission, or other people&apos;s brands and work without the right to use them.</li>
          <li>Attacking AdMuse, getting around its limits, or using it through automated tools.</li>
        </ul>
        <p>We may remove work or close an account that breaks these rules.</p>
      </LegalSection>

      <LegalSection title="Leaving">
        <p>You can delete your account on your profile page at any time. Download the ads you want to keep first.</p>
      </LegalSection>

      <LegalSection title="Responsibility">
        <p>
          AdMuse is provided as it is, without a promise that it always works or that an ad fits your purpose. As far as the
          law allows, we aren&apos;t responsible for lost profit, lost data or other indirect loss from using it. Nothing here
          takes away rights that the law gives you as a consumer.
        </p>
      </LegalSection>

      <LegalSection title="Law, changes and contact">
        <p>
          The law of {OPERATOR.country} applies. When these terms change, we change the date at the top, and we tell you about
          important changes by email first. Questions go to {OPERATOR.email}.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
