import type { ClerkProvider } from "@clerk/nextjs";
import type { UIProvider } from "@clerk/nextjs/preview";
import type { ComponentProps } from "react";

// How Clerk's own components look. Variables go on ClerkProvider and point at
// our tokens. Element classes go on each component, never on the provider,
// because there they leak into the profile modal. Clerk caps inputs at 36 px,
// so inputs carry max-h-none.

export const clerkVariables = {
  colorPrimary: "var(--color-ink)",
  colorPrimaryForeground: "var(--color-cream)",
  colorBackground: "var(--color-cream)",
  colorForeground: "var(--color-ink)",
  colorMutedForeground: "var(--color-muted)",
  colorInput: "var(--color-surface)",
  colorInputForeground: "var(--color-ink)",
  colorBorder: "var(--color-line)",
  colorDanger: "var(--color-danger)",
  colorRing: "var(--color-teal)",
  colorShadow: "var(--color-ink)",
  fontFamily: "var(--font-sans)",
  fontFamilyButtons: "var(--font-sans)",
  borderRadius: "var(--radius-md)",
};

/**
 * Clerk's forms and windows. The first step of sign-in and sign-up sits under our
 * own heading, so it needs none. Organizations are called teams.
 */
export const clerkLocalization = {
  signIn: { start: { title: "", subtitle: "", titleCombined: "", subtitleCombined: "" } },
  signUp: { start: { title: "", subtitle: "", titleCombined: "", subtitleCombined: "" } },
  formFieldInputPlaceholder__organizationName: "Team name",
  createOrganization: { title: "Create team", formButtonSubmit: "Create team" },
  organizationProfile: {
    navbar: { title: "Team", description: "Manage your team." },
    profilePage: {
      dangerSection: {
        leaveOrganization: {
          title: "Leave team",
          messageLine1: "Are you sure you want to leave this team? You will lose access to its chats.",
          messageLine2: "An admin can invite you back.",
          successMessage: "You have left the team.",
        },
      },
    },
  },
} satisfies ComponentProps<typeof ClerkProvider>["localization"];

/** The account menu, which says "organization" where we say "team". Anything left out keeps Clerk's English. */
export const accountMenuLocalization = {
  messages: {
    userButton: {
      organizations: { personal: "Personal", notSelected: "No team open", loading: "Loading teams…" },
      manage: { organization: "Manage team", createOrganization: "Create team", invite: "Invite people" },
    },
  },
} satisfies ComponentProps<typeof UIProvider>["localization"];

/** <SignIn /> and <SignUp />: flat on the page, under our own heading. */
export const authAppearance = {
  options: {
    elevation: "flush",
    logoPlacement: "none",
    socialButtonsVariant: "blockButton",
    socialButtonsPlacement: "bottom",
    // First and last name on sign-up, the closest Clerk has to "Full name".
    showOptionalFields: true,
  },
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none",
    card: "w-full gap-6 bg-transparent p-0",
    // Our own heading stands in for the first step's (see clerkLocalization);
    // later steps ("Check your email") keep Clerk's.
    header: "items-start text-left empty:hidden",
    headerTitle: "font-display text-h2 text-ink",
    headerSubtitle: "text-body-sm text-muted",
    form: "gap-4",
    formFieldRow: "gap-4",
    // The design shows placeholders only; labels stay for screen readers.
    formFieldLabelRow: "sr-only",
    formFieldLabel: "text-body-sm text-ink",
    formFieldInput:
      "h-14 max-h-none rounded-full border-hairline border-line/60 bg-surface px-6 text-body text-ink shadow-none placeholder:text-muted focus:border-line focus:shadow-glow-teal",
    formFieldInputShowPasswordButton: "mr-3 text-ink",
    formFieldAction: "text-body-sm text-ink underline underline-offset-4 hover:text-muted",
    formFieldHintText: "px-6 text-caption text-muted",
    formFieldErrorText: "px-6 text-caption text-danger",
    formButtonPrimary:
      "h-14 rounded-full bg-ink text-nav font-medium normal-case text-cream shadow-none hover:bg-line focus-visible:shadow-glow-teal",
    dividerRow: "my-1",
    dividerLine: "bg-line/25",
    dividerText: "font-display text-body-sm uppercase text-muted",
    socialButtons: "flex flex-col gap-3",
    socialButtonsBlockButton:
      "h-13 rounded-full border-hairline border-ink bg-transparent shadow-none hover:bg-subtle focus-visible:shadow-glow-teal",
    socialButtonsBlockButtonText: "text-body font-medium text-ink",
    footer: "bg-none bg-transparent",
    footerAction: "justify-center gap-3 bg-transparent",
    footerActionText: "text-body text-muted",
    footerActionLink: "rounded-full bg-mint px-5 py-2 text-body font-medium text-ink no-underline hover:bg-teal hover:no-underline",
    identityPreview: "rounded-full border-hairline border-line/60 bg-surface",
    otpCodeFieldInput: "border-line/60",
    alert: "rounded-md",
  },
} as const;
