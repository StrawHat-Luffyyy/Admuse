import { Bell, Box, Download, Heart, House, Image as ImageIcon, Mail, Plus, SendHorizontal, Sparkles, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { AccountButton } from "@/components/account-button";
import { FewerOrUpgrade, LimitNotice } from "@/components/studio/limit-notice";
import { MessageBubble } from "@/components/studio/message-bubble";
import { AppHeader } from "@/components/app-header";
import { SiteFooter } from "@/components/site-footer";
import { AuthShell } from "@/components/auth/auth-shell";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { ActionCard } from "@/components/ui/action-card";
import { AspectToggle } from "@/components/ui/aspect-toggle";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NavButton, NavItem } from "@/components/ui/nav-item";
import { Panel } from "@/components/ui/panel";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { DialogDemo } from "@/app/design-system/_components/dialog-demo";
import { SheetDemo } from "@/app/design-system/_components/sheet-demo";
import { EDIT_MODES, MODES } from "@/components/studio/modes";
import { IdeasDemo, PreviewDemo, UpscaleDemo, VariationDemo, VersionDemo } from "@/app/design-system/_components/variation-demo";
import { Pill } from "@/components/ui/pill";
import avatar from "@/public/design-system/avatar.png";

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="font-display text-caption text-muted uppercase">{label}</span>
      {children}
    </div>
  );
}

const BUTTONS = [
  { variant: "primary", label: "Primary", icon: Sparkles },
  { variant: "action", label: "Action", icon: Zap },
  { variant: "secondary", label: "Secondary", icon: Download },
  { variant: "ghost", label: "Ghost", icon: undefined },
  { variant: "danger", label: "Danger", icon: undefined },
] as const;

/** Every variant of every component in each state, side by side. */
export function States() {
  return (
    <section aria-labelledby="states-title" className="grid gap-5">
      <h2 id="states-title" className="font-display text-h1 uppercase">
        States
      </h2>

      <Panel title="Buttons">
        <div className="grid gap-5">
          {BUTTONS.map(({ variant, label, icon }) => (
            <div key={variant} className="flex flex-wrap gap-4">
              <Labeled label="Default"><Button variant={variant} icon={icon}>{label}</Button></Labeled>
              <Labeled label="Hover"><Button variant={variant} icon={icon} state="hover">{label}</Button></Labeled>
              <Labeled label="Focus"><Button variant={variant} icon={icon} state="focus">{label}</Button></Labeled>
              <Labeled label="Active"><Button variant={variant} icon={icon} state="active">{label}</Button></Labeled>
              <Labeled label="Disabled"><Button variant={variant} icon={icon} disabled>{label}</Button></Labeled>
              <Labeled label="Loading"><Button variant={variant} icon={icon} loading>{label}</Button></Labeled>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Icon buttons">
          <div className="flex flex-wrap gap-5">
            <Labeled label="Round"><IconButton icon={Bell} label="Notifications" shape="round" /></Labeled>
            <Labeled label="Default"><IconButton icon={Heart} label="Favorite" /></Labeled>
            <Labeled label="Hover"><IconButton icon={Heart} label="Favorite" state="hover" /></Labeled>
            <Labeled label="Focus"><IconButton icon={Heart} label="Favorite" state="focus" /></Labeled>
            <Labeled label="Pressed"><IconButton icon={Heart} label="Favorite" aria-pressed /></Labeled>
            <Labeled label="Disabled"><IconButton icon={Heart} label="Favorite" disabled /></Labeled>
          </div>
        </Panel>

        <Panel title="Pills and aspect toggle">
          <div className="grid gap-5">
            <div className="flex flex-wrap gap-3">
              <Pill tone="mint" icon={Zap}>Pro</Pill>
              <Pill tone="subtle">Free</Pill>
              <Pill tone="outline">New</Pill>
              <Pill tone="soft" dot>AI enhanced</Pill>
              <Pill tone="soft" icon={Box}>Generated</Pill>
              <Pill tone="mint" size="sm">Small</Pill>
            </div>
            <Labeled label="Interactive (arrow keys)"><AspectToggle defaultValue="4:5" className="w-72" /></Labeled>
            <Labeled label="Disabled"><AspectToggle disabled className="w-72" /></Labeled>
          </div>
        </Panel>

        <Panel title="Inputs">
          <div className="grid gap-5 sm:grid-cols-2">
            <Labeled label="Default"><Input icon={Mail} placeholder="Email address" aria-label="Email, default" /></Labeled>
            <Labeled label="Focus"><Input icon={Mail} placeholder="Email address" aria-label="Email, focus" className="border-teal focus-glow" /></Labeled>
            <Labeled label="Filled"><Input icon={Mail} defaultValue="maya@studio.co" aria-label="Email, filled" /></Labeled>
            <Labeled label="Error"><Input icon={Mail} defaultValue="maya@studio" aria-label="Email, error" error="Enter a full email address." /></Labeled>
            <Labeled label="Disabled"><Input icon={Mail} placeholder="Email address" aria-label="Email, disabled" disabled /></Labeled>
            <Labeled label="Password (try the eye)"><PasswordInput defaultValue="password" aria-label="Password example" /></Labeled>
          </div>
        </Panel>

        <Panel title="Checkboxes">
          <div className="flex flex-wrap gap-6">
            <Labeled label="Unchecked"><Checkbox label="Remember me" /></Labeled>
            <Labeled label="Checked"><Checkbox label="Remember me" defaultChecked /></Labeled>
            <Labeled label="Focus"><Checkbox label="Remember me" className="focus-glow" /></Labeled>
            <Labeled label="Disabled"><Checkbox label="Remember me" disabled /></Labeled>
            <Labeled label="Disabled, checked"><Checkbox label="Remember me" disabled defaultChecked /></Labeled>
          </div>
        </Panel>

        <Panel title="Navigation">
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="Active"><NavItem href="#" icon={House} active className="w-56">Home</NavItem></Labeled>
            <Labeled label="Default"><NavItem href="#" icon={House} className="w-56">Home</NavItem></Labeled>
            <Labeled label="Hover"><NavItem href="#" icon={House} state="hover" className="w-56">Home</NavItem></Labeled>
            <Labeled label="Focus"><NavItem href="#" icon={House} state="focus" className="w-56">Home</NavItem></Labeled>
            <Labeled label="Button"><NavButton icon={House} className="w-56">Home</NavButton></Labeled>
            <Labeled label="Button, disabled"><NavButton icon={House} disabled className="w-56">Home</NavButton></Labeled>
          </div>
        </Panel>

        <Panel title="Cards">
          <div className="grid gap-4">
            <Labeled label="Default"><ActionCard href="#" icon={ImageIcon} title="Generate Ad" description="Create product ads with AI." className="w-full max-w-80" /></Labeled>
            <Labeled label="Hover"><ActionCard href="#" icon={ImageIcon} title="Generate Ad" description="Create product ads with AI." state="hover" className="w-full max-w-80" /></Labeled>
            <Labeled label="Focus"><ActionCard href="#" icon={ImageIcon} title="Generate Ad" description="Create product ads with AI." state="focus" className="w-full max-w-80" /></Labeled>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Ad variation">
          <div className="grid gap-5">
            <VariationDemo />
            <Labeled label="Versions"><VersionDemo /></Labeled>
            <PreviewDemo />
            <UpscaleDemo />
          </div>
        </Panel>

        <Panel title="Loading and sheets">
          <div className="grid gap-5">
            <Labeled label="Skeleton"><Skeleton className="h-16 w-72 max-w-full" /></Labeled>
            <Labeled label="Sheet (left drawer, full screen)"><SheetDemo /></Labeled>
            <Labeled label="Dialog (a question)"><DialogDemo /></Labeled>
          </div>
        </Panel>
      </div>

      <Panel title="Composer input">
        <div className="grid gap-5 sm:grid-cols-2">
          <Labeled label="Pill (grows to four lines)">
            <Textarea
              placeholder="Describe your next edit…"
              aria-label="Prompt example"
              leading={<span className="grid size-9 place-items-center" aria-hidden><Plus className="size-5" /></span>}
              trailing={<IconButton icon={SendHorizontal} label="Send" className="size-9 rounded-full border-0 bg-transparent" />}
            />
          </Labeled>
          <Labeled label="Mode pills (Remove is on)">
            <div className="flex flex-wrap gap-2">
              <Button variant="action" icon={MODES.remove.icon}>{MODES.remove.submit}</Button>
              {EDIT_MODES.map((mode) => (
                <Button key={mode} variant="secondary" icon={MODES[mode].icon} aria-pressed={mode === "remove"} className={mode === "remove" ? "bg-subtle" : undefined}>
                  {MODES[mode].label}
                </Button>
              ))}
            </div>
          </Labeled>
          <Labeled label="Ideas (try one)"><IdeasDemo /></Labeled>
          <Labeled label="Pill, error">
            <Textarea defaultValue="" aria-label="Prompt error example" placeholder="Describe your ad…" error="Describe the ad first." />
          </Labeled>
        </div>
      </Panel>

      <Panel title="Plan limits">
        <div className="grid gap-5 sm:grid-cols-2">
          <Labeled label="Nothing left, can buy a bigger plan">
            <LimitNotice text="You've used all 10 generations this month. They reset on 1 January." canUpgrade className="w-full" />
          </Labeled>
          <Labeled label="Nothing left, can't buy">
            <LimitNotice text="This team needs the Team plan to make ads. Ask an admin to upgrade." canUpgrade={false} className="w-full" />
          </Labeled>
          <Labeled label="Nothing left, while plans aren't sold">
            <LimitNotice text="You've used all 10 generations this month. They reset on 1 January." canUpgrade={false} className="w-full" />
          </Labeled>
          <Labeled label="Fewer left than the prompt needs">
            <FewerOrUpgrade left={1} canUpgrade />
          </Labeled>
        </div>
      </Panel>

      <Panel title="Header and logo">
        <div className="grid gap-5">
          <Labeled label="Studio active">
            <AppHeader active="studio" credits={240} account={<Avatar src={avatar} alt="Sample avatar" />} className="w-full" />
          </Labeled>
          <Labeled label="Signed out">
            <AppHeader className="w-full" />
          </Labeled>
          <Labeled label="Visitor, on the landing page">
            <AppHeader visitor className="w-full" />
          </Labeled>
          <Labeled label="Footer of the public pages">
            <div className="w-full"><SiteFooter page="Design system" /></div>
          </Labeled>
          <Labeled label="Account menu, sidebar row (Clerk, your own account)">
            <div className="w-72">
              <AccountButton variant="row" />
            </div>
          </Labeled>
          <div className="flex flex-wrap items-center gap-8">
            <Labeled label="Logo"><Logo /></Labeled>
            <Labeled label="Mark only"><Logo markOnly /></Labeled>
          </div>
        </div>
      </Panel>

      <Panel title="Messages in a team">
        <ol className="grid max-w-lg gap-4">
          <MessageBubble role="user" sender="Sample Teammate" text="Put it on wet stone with morning light." />
          <MessageBubble role="assistant" text="Two ads from your product photo." />
          <MessageBubble role="user" sender="You" note="Edit · from the original" text="Make the light warmer." />
        </ol>
      </Panel>

      <Panel title="Sign in and sign up">
        <Labeled label="AuthShell, photo right (Clerk's form goes where the placeholder is)">
          <AuthShell
            photoSide="right"
            eyebrow="Sign in"
            title="Continue with AdMuse"
            subtitle="Sign in to create, edit, and generate product ads with AI."
            photo={{ src: "/sample/perfume-ad.webp", alt: "Lumière perfume on mint water with white lilies" }}
            caption="Turn your products into stunning ads with AI"
          >
            <div className="grid h-60 place-items-center rounded-lg border-hairline border-dashed border-line/40 text-body-sm text-muted">
              &lt;SignIn /&gt; or &lt;SignUp /&gt;
            </div>
          </AuthShell>
        </Labeled>
      </Panel>
    </section>
  );
}
