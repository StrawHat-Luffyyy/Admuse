import { ArrowRight, Calendar, CalendarSync, Layers, Link2, LockKeyhole, type LucideIcon, Mail, User, Zap } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { deleteAccountAction } from "@/app/profile/actions";
import { AccountButton } from "@/components/account-button";
import { AppHeader } from "@/components/app-header";
import { Logo } from "@/components/logo";
import { ManageButton } from "@/components/pricing/plan-buttons";
import { BillingRow, ChangePasswordButton, EditPictureButton, EditProfileButton, SettingsRow, SignOutRow } from "@/components/profile/clerk-buttons";
import { DeleteAccount } from "@/components/profile/delete-account";
import { Barcode } from "@/components/ui/barcode";
import { buttonVariants } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Divider } from "@/components/ui/divider";
import { NavItem } from "@/components/ui/nav-item";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { getBillingDate, getProfile, getTeamName, getTeamsLeft, type Profile } from "@/lib/account/profile";
import { requireWorkspace } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getUsage } from "@/lib/data/studio";
import { settleVisit } from "@/lib/jobs/visit";
import { resetsOn } from "@/lib/limits";
import { salesOpen } from "@/lib/sales";
import { isTeam } from "@/lib/workspace";

export const metadata: Metadata = { title: "Profile · AdMuse" };

// Deleting an account cleans up once more in after(), 70 s later.
export const maxDuration = 150;

const CARD = "rounded-lg border-hairline border-line/60 bg-surface/60 px-5 sm:px-8";
const PLAN_NAME = { free: "Free", pro: "Pro", team: "Team", "unpaid-team": "No plan" } as const;

async function ProfileHeader() {
  const { workspaceId, entitlements } = await requireWorkspace();
  await settleVisit(workspaceId);
  const { left } = await getUsage(workspaceId, entitlements.generations);
  return <AppHeader credits={left} account={<AccountButton />} className="shrink-0" />;
}

/** The person's picture, or the AdMuse mark until they add one. Fills its parent. */
function Picture({ src, sizes }: { src: string | null; sizes: string }) {
  if (src) return <Image src={src} alt="" fill sizes={sizes} className="object-cover" />;
  return (
    <span className="absolute inset-0 grid place-items-center bg-mint">
      <Logo markOnly />
    </span>
  );
}

/** A number or date with its icon, in the plan and usage cards. */
function Fact({ icon: Icon, label, note, children }: { icon: LucideIcon; label: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <Icon className="size-9 shrink-0" strokeWidth={1.5} aria-hidden />
      <dl>
        <dt className="text-body-sm">{label}</dt>
        <dd className="font-display text-h2">{children}</dd>
        {note && <dd className="text-caption text-muted">{note}</dd>}
      </dl>
    </div>
  );
}

function AccountRow({ icon: Icon, label, children, action }: { icon: LucideIcon; label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid min-h-14 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-2 md:grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.6fr)_7rem]">
      <Icon className="size-6" strokeWidth={1.5} aria-hidden />
      <dt className="font-medium">{label}</dt>
      <dd className="min-w-0 break-words max-md:col-start-2 max-md:row-start-2">{children}</dd>
      {action && <dd className="max-md:col-start-3 max-md:row-span-2 max-md:row-start-1">{action}</dd>}
    </div>
  );
}

function Portrait({ picture }: Pick<Profile, "picture">) {
  return (
    <CornerFrame className="p-5 max-lg:hidden">
      <div className="relative aspect-[5/6] overflow-hidden rounded-lg">
        <Picture src={picture} sizes="384px" />
        <p
          aria-hidden
          className={cn("absolute bottom-4 left-5 font-display text-nav uppercase", picture ? "text-cream text-shadow-[0_1px_6px_var(--color-ink)]" : "text-ink")}
        >
          AdMuse <br />
          Creative <br />
          Profile
        </p>
        {picture && <Logo markOnly className="absolute right-4 bottom-5 brightness-0 invert" />}
      </div>
    </CornerFrame>
  );
}

function Person({ profile }: { profile: Profile }) {
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden max-md:hidden">
        <span className="absolute top-24 right-10 size-104 rounded-full border border-ink/15 mask-b-from-20% mask-b-to-45%" />
        <span className="glow-streak absolute top-20 right-24 h-9 w-72 -rotate-40" />
        <Barcode orientation="vertical" className="absolute top-2 right-0 h-40 w-4" />
      </div>
      <div className="relative">
        <h1 className="font-display text-h1 lg:text-title">My Profile</h1>
        <p className="mt-2">Manage your account and subscription</p>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-6 md:mt-10">
          <div className="flex min-w-0 items-center gap-6 sm:gap-9">
            <div className="relative shrink-0">
              <div className="relative size-24 overflow-hidden rounded-lg sm:size-31">
                <Picture src={profile.picture} sizes="124px" />
              </div>
              <EditPictureButton className="absolute -right-3 -bottom-1 size-11 [&_svg]:size-5" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <h2 className="font-display text-h2 break-words">{profile.name}</h2>
              <p className="break-all">{profile.email}</p>
              <p className="flex items-center gap-3 text-body-sm sm:text-body">
                <Calendar className="size-5 shrink-0" strokeWidth={1.5} aria-hidden />
                Member since {profile.memberSince}
              </p>
            </div>
          </div>
          <EditProfileButton />
        </div>
      </div>
    </div>
  );
}

/** Asks Clerk about every team, so it streams in and the rest of the page doesn't wait for it. */
async function DeleteSection({ teams }: { teams: ReturnType<typeof getTeamsLeft> }) {
  return <DeleteAccount teams={await teams} remove={deleteAccountAction} />;
}

async function ProfileContent() {
  const session = await requireWorkspace();
  const { workspaceId, userId, entitlements, isAdmin } = session;
  await settleVisit(workspaceId);
  const paid = entitlements.plan === "pro" || entitlements.plan === "team";
  const inTeam = isTeam(workspaceId);
  // Started now and awaited in DeleteSection. It never throws.
  const teams = getTeamsLeft(userId);
  const [profile, teamName, billing, usage] = await Promise.all([
    getProfile(userId),
    getTeamName(session),
    paid ? getBillingDate(session) : null,
    getUsage(workspaceId, entitlements.generations),
  ]);
  if (!profile) return <p className="py-20 text-center text-nav">This account has been deleted.</p>;

  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Portrait picture={profile.picture} />

      {/* Only the right hand corners, as in the design: the left ones belong to the other column. */}
      <CornerFrame className="lg:row-span-2 lg:p-4 lg:pl-0 max-lg:[&>span]:hidden [&>span:nth-child(odd)]:hidden">
        <Person profile={profile} />

        <section aria-label="Plan" className={cn(CARD, "mt-8 flex flex-wrap items-center gap-x-10 gap-y-5 py-6")}>
          <div>
            <Pill tone={paid ? "mint" : "subtle"} icon={paid ? Zap : undefined} className="h-10 px-6 text-section">
              {PLAN_NAME[entitlements.plan]}
            </Pill>
            <p className="mt-2">{teamName ? `${teamName}'s plan` : "Your current plan"}</p>
          </div>
          {billing && (
            <>
              <Divider orientation="vertical" className="max-sm:hidden" />
              <Fact icon={Calendar} label={billing.label}>{billing.date}</Fact>
            </>
          )}
          <div className="max-sm:w-full sm:ml-auto">
            {inTeam && !isAdmin ? (
              <p className="text-body-sm text-muted">Ask an admin to change the plan.</p>
            ) : paid ? (
              <ManageButton buyer={inTeam ? "organization" : "user"} variant="action" className="h-12 px-8 text-body normal-case max-sm:w-full">
                Manage Plan
                <ArrowRight aria-hidden />
              </ManageButton>
            ) : !salesOpen() ? (
              <p className="text-body-sm text-muted">Bigger plans are coming soon.</p>
            ) : (
              <Link href="/pricing" className={cn(buttonVariants({ variant: "action" }), "h-12 px-8 text-body normal-case max-sm:w-full")}>
                See plans
                <ArrowRight aria-hidden />
              </Link>
            )}
          </div>
        </section>

        <section aria-labelledby="usage" className={cn(CARD, "mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-6")}>
          <div>
            <h2 id="usage" className="font-display text-section">Usage</h2>
            <p className="mt-1 text-body-sm">{teamName ? "Your team's generations this month" : "Your generations this month"}</p>
          </div>
          <Divider orientation="vertical" className="max-xl:hidden" />
          <Fact icon={Layers} label="Generations used" note={`of ${usage.limit}`}>{usage.used}</Fact>
          <Divider orientation="vertical" className="max-xl:hidden" />
          <Fact icon={CalendarSync} label="Generations left" note={`Resets on ${resetsOn(new Date())}`}>{usage.left}</Fact>
        </section>

        <h2 className="mt-7 px-2 font-display text-section">Account</h2>
        <dl className={cn(CARD, "mt-3 divide-y divide-ink/15")}>
          <AccountRow icon={Mail} label="Email">{profile.email}</AccountRow>
          <AccountRow icon={LockKeyhole} label="Password" action={<ChangePasswordButton hasPassword={profile.hasPassword} />}>
            {profile.hasPassword ? (
              <>
                <span aria-hidden>••••••••</span>
                <span className="sr-only">Set</span>
              </>
            ) : (
              <span className="text-muted">Not set</span>
            )}
          </AccountRow>
          <AccountRow icon={Link2} label="Connected accounts">
            {profile.connections.length === 0 && <span className="text-muted">None</span>}
            <span className="flex flex-wrap gap-2">
              {profile.connections.map(({ provider, label }) => (
                <Pill key={provider} className="h-9 text-body normal-case">
                  <Image src={`https://img.clerk.com/static/${encodeURIComponent(provider)}.svg`} alt="" width={20} height={20} unoptimized />
                  {label}
                </Pill>
              ))}
            </span>
          </AccountRow>
        </dl>
        <div className="mt-6">
          <Suspense fallback={<Skeleton className="h-12 rounded-md" />}>
            <DeleteSection teams={teams} />
          </Suspense>
        </div>
      </CornerFrame>

      <CornerFrame className="self-start border-x border-ink/15 p-5 [&>span:nth-child(-n+2)]:hidden">
        <nav aria-label="Account" className="flex flex-col gap-3">
          <NavItem href="/profile" icon={User} active className="h-12 rounded-md text-body">Profile</NavItem>
          <BillingRow team={inTeam && isAdmin} />
          <SettingsRow />
          <div className="mt-6">
            <SignOutRow />
          </div>
        </nav>
        <Barcode className="mt-10 h-4 opacity-60" />
      </CornerFrame>
    </div>
  );
}

function ProfileFallback() {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Skeleton className="h-120 rounded-lg max-lg:hidden" />
      <Skeleton className="h-180 rounded-lg" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-3 sm:p-4 lg:gap-10 lg:p-6">
      <Suspense fallback={<Skeleton className="h-28 shrink-0 rounded-xl md:h-19" />}>
        <ProfileHeader />
      </Suspense>
      <main className="mx-auto w-full max-w-[84rem] flex-1">
        <Suspense fallback={<ProfileFallback />}>
          <ProfileContent />
        </Suspense>
      </main>
    </div>
  );
}
