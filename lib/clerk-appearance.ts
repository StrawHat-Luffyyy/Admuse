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

/** The first step of each form sits under our own heading, so it needs none. */
export const clerkLocalization = {
  signIn: { start: { title: "", subtitle: "", titleCombined: "", subtitleCombined: "" } },
  signUp: { start: { title: "", subtitle: "", titleCombined: "", subtitleCombined: "" } },
};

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

/** <UserButton /> in the header (avatar) and at the bottom of the sidebar (row). */
export const userButtonAppearance = {
  elements: {
    userButtonTrigger: "rounded-full focus:shadow-glow-teal",
    userButtonAvatarBox: "size-11",
    userButtonPopoverCard: "rounded-lg border-hairline border-line/60 bg-surface shadow-panel",
    userButtonPopoverActionButton: "text-body-sm text-ink hover:bg-subtle",
    userButtonPopoverFooter: "hidden",
  },
} as const;

export const userRowAppearance = {
  elements: {
    ...userButtonAppearance.elements,
    rootBox: "w-full",
    userButtonTrigger: "w-full justify-start rounded-md px-1 py-2 hover:bg-subtle focus:shadow-glow-teal",
    userButtonBox: "w-full flex-row-reverse justify-end gap-3",
    userButtonOuterIdentifier: "truncate pl-0 text-body-sm font-medium text-ink",
    userButtonAvatarBox: "size-10",
  },
} as const;
