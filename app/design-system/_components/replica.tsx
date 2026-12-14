import {
  Box,
  Download,
  Heart,
  House,
  Image as ImageIcon,
  LogOut,
  Mail,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash,
  Upload,
  Zap,
} from "lucide-react";
import { ActionCard } from "@/components/ui/action-card";
import { AspectToggle } from "@/components/ui/aspect-toggle";
import { Barcode } from "@/components/ui/barcode";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Divider } from "@/components/ui/divider";
import { IconButton } from "@/components/ui/icon-button";
import { ImageTile } from "@/components/ui/image-tile";
import { Input } from "@/components/ui/input";
import { NavItem } from "@/components/ui/nav-item";
import { Panel } from "@/components/ui/panel";
import { PasswordInput } from "@/components/ui/password-input";
import { Pill } from "@/components/ui/pill";
import { cn } from "@/lib/cn";
import lily from "@/public/design-system/lily.png";
import perfume from "@/public/design-system/perfume.png";
import silk from "@/public/design-system/silk.png";
import { TokenHex } from "./token-hex";

const SWATCHES = [
  { name: "Cream", token: "--color-cream", className: "bg-cream border-hairline border-ink/25" },
  { name: "Ink", token: "--color-ink", className: "bg-ink" },
  { name: "Mint", token: "--color-mint", className: "bg-mint" },
  { name: "Teal", token: "--color-teal", className: "bg-teal" },
  { name: "Yellow", token: "--color-yellow", className: "bg-yellow" },
] as const;

const SPACING = [
  { label: "8", className: "size-4.5" },
  { label: "16", className: "size-7" },
  { label: "24", className: "size-10" },
  { label: "32", className: "size-13" },
  { label: "48", className: "size-19" },
];

/** The panels of prompt-assets/admuse-design-system.png, in the same order. */
export function Replica() {
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 lg:grid-cols-[575fr_796fr]">
        <Panel title="Color palette">
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5">
            {SWATCHES.map((swatch) => (
              <li key={swatch.name}>
                <span className={cn("block h-20 rounded-md", swatch.className)} />
                <span className="mt-2 block font-sans text-body-sm font-semibold">{swatch.name}</span>
                <span className="block font-display text-body-sm">
                  <TokenHex token={swatch.token} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Typography">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-stretch">
            <span aria-hidden className="shrink-0 pr-2 font-display text-specimen">
              Aa
            </span>
            <Divider orientation="vertical" className="max-sm:hidden" />
            <dl className="flex min-w-0 flex-1 flex-col justify-center gap-6">
              <div>
                <dt className="font-display text-body font-bold">
                  Space Grotesk <span className="font-normal">(Display)</span>
                </dt>
                <dd className="text-caption">Bold for headlines and key sections</dd>
              </div>
              <div>
                <dt className="font-sans text-body">Inter (Body)</dt>
                <dd className="text-caption">Clean, readable, and versatile for UI and content</dd>
              </div>
            </dl>
            <Divider orientation="vertical" className="max-sm:hidden" />
            <dl className="flex shrink-0 flex-col justify-center gap-2">
              <div>
                <dt className="font-display text-h1 whitespace-nowrap uppercase">H1 Headline</dt>
                <dd className="text-caption">48 / Bold</dd>
              </div>
              <div>
                <dt className="font-display text-h2 uppercase">H2 Subhead</dt>
                <dd className="text-caption">24 / Semibold</dd>
              </div>
              <div>
                <dt className="font-sans text-body">Body Text</dt>
                <dd className="text-caption">16 / Regular</dd>
              </div>
            </dl>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[388fr_308fr_316fr_318fr]">
        <Panel title="Buttons">
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Button variant="primary" icon={Sparkles}>Primary</Button>
            <Button variant="action" icon={Zap}>Action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="secondary" icon={Download}>Export</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="secondary" icon={Plus}>Add</Button>
          </div>
        </Panel>

        <Panel title="Pills / Tags">
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-3">
              <Pill tone="mint" icon={Zap}>Pro</Pill>
              <Pill tone="subtle">Free</Pill>
              <Pill tone="outline">New</Pill>
            </div>
            <div className="flex flex-wrap gap-3">
              <Pill tone="soft" size="sm" dot>AI enhanced</Pill>
              <Pill tone="soft" size="sm" icon={Box}>Generated</Pill>
            </div>
            <AspectToggle />
          </div>
        </Panel>

        <Panel title="Form elements">
          <form className="grid gap-4" action="#">
            <Input icon={Mail} type="email" placeholder="Email address" aria-label="Email address" />
            <PasswordInput placeholder="Password" aria-label="Password" defaultValue="password" />
            <Checkbox label="Remember me" defaultChecked />
          </form>
        </Panel>

        <Panel title="Cards / Containers">
          <ActionCard
            href="#"
            icon={ImageIcon}
            title="Generate Ad"
            description="Create product ads with AI."
            className="lg:mt-6"
          />
        </Panel>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[398fr_278fr_328fr_324fr]">
        <Panel title="Image styles">
          <div className="grid h-34 grid-cols-[130fr_110fr_96fr] gap-3">
            <ImageTile src={perfume} alt="Lumière perfume bottle" className="h-full" />
            <ImageTile src={lily} alt="White lily" className="h-full" />
            <ImageTile src={silk} alt="White silk" className="h-full" />
          </div>
        </Panel>

        <Panel title="Navigation">
          <nav aria-label="Navigation example" className="grid gap-2">
            <NavItem href="#" icon={House} active>Home</NavItem>
            <NavItem href="#" icon={Zap}>Plan &amp; Billing</NavItem>
            <NavItem href="#" icon={SlidersHorizontal}>Preferences</NavItem>
            <NavItem href="#" icon={LogOut}>Sign Out</NavItem>
          </nav>
        </Panel>

        <Panel title="Other elements">
          <div className="flex flex-wrap gap-3">
            <IconButton icon={Upload} label="Upload" />
            <IconButton icon={Download} label="Download" />
            <IconButton icon={Pencil} label="Edit" />
            <IconButton icon={Trash} label="Delete" />
            <IconButton icon={Heart} label="Favorite" />
          </div>
          <Divider className="my-5" />
          <div className="flex items-center justify-between gap-6">
            <CornerFrame arm="sm" className="size-19 shrink-0" />
            <Barcode className="h-9 w-36" />
          </div>
        </Panel>

        <Panel title="Spacing" note="(8pt system)">
          <ul className="flex items-end justify-between gap-2 pt-2">
            {SPACING.map((step) => (
              <li key={step.label} className="flex flex-col items-center gap-3">
                <span aria-hidden className={cn("rounded-sm bg-mint", step.className)} />
                <span className="text-body-sm">{step.label}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
