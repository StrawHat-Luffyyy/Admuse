import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { OPERATOR } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy · AdMuse",
  description: "What AdMuse stores about you, who else handles it, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

// Every claim here describes the code. When the code changes what it stores or
// sends, change this text and LEGAL_UPDATED with it.
export default function PrivacyPage() {
  return (
    <LegalPage
      page="Privacy"
      title="Privacy policy"
      intro={
        <p>
          AdMuse turns product photos into ads. It is run by {OPERATOR.name} in {OPERATOR.country}. This page says what is
          stored, who handles it, and how to have it deleted.
        </p>
      }
    >
      <LegalSection title="What we store">
        <ul>
          <li><strong>Your account:</strong> your name, email address, password or Google sign-in, and a picture if you add one.</li>
          <li><strong>Your work:</strong> the photos you upload, your prompts and headlines, and the ads made from them.</li>
          <li><strong>Your usage:</strong> how many images you made each month, and short-lived counts that stop abuse.</li>
        </ul>
        <p>We don&apos;t sell any of it, show you advertising, or use analytics to follow what you do.</p>
      </LegalSection>

      <LegalSection title="Who handles it for us">
        <ul>
          <li><strong>Clerk</strong> stores your account and signs you in.</li>
          <li>
            <strong>Cloudinary</strong> stores your photos and ads, and runs the AI that makes them. It receives your photo and
            your prompt. Some of the AI models it offers are made by other companies, which may process them too.
          </li>
          <li><strong>Prisma</strong> hosts the database with your prompts, headlines and usage.</li>
          <li><strong>Vercel</strong> runs the website. Like any web host, it sees technical data about each visit, such as your IP address.</li>
          <li><strong>Google</strong>, only if you choose to sign in with it.</li>
        </ul>
        <p>These companies may handle your data in other countries than yours.</p>
      </LegalSection>

      <LegalSection title="Why we use it">
        <p>
          We use your account and your work to provide AdMuse to you. We use the counts and technical data to keep it
          working and to stop abuse.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>We use cookies only to sign you in, keep you signed in, and tell people from bots.</p>
      </LegalSection>

      <LegalSection title="Who can see your work">
        <ul>
          <li>Your photos and ads are private. Each one opens only through a link that AdMuse makes for you.</li>
          <li>Those links don&apos;t expire. Anyone you give one to can open that image until it is deleted.</li>
          <li>While an ad is being made, it sits for a short time at an address nobody could guess, before it is made private.</li>
          <li>In a team, every member sees the team&apos;s chats and who wrote each prompt.</li>
          <li>We may look at your work if you ask for help, if we have to look into abuse, or if the law requires it.</li>
        </ul>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>
          We keep your work until you delete it. Deleting a chat deletes its photos and ads. Deleting your account, on your
          profile page, deletes your account, your personal chats and all their images. A photo you upload but never use is
          deleted within a few days. Two things remain:
        </p>
        <ul>
          <li>Chats you wrote in a team with other members stay with that team.</li>
          <li>Counts that stop abuse stay for up to a few days, and technical logs and backups until our hosts remove them.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          You can see and change your details on your profile page. Depending on where you live, you may also have the right to
          get a copy of your data, to have it corrected or deleted, to object to how it is used, or to complain to your data
          protection authority. Write to us and we will help.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>AdMuse is for people aged 18 and over.</p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          When this policy changes, we change the date at the top. If the change is important, we tell you by email first.
          Questions go to {OPERATOR.email}.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
