import { Button } from "@/components/ui/button";
import { AD_IDEAS } from "@/lib/ad-ideas";
import { cn } from "@/lib/cn";

type AdIdeasProps = {
  /** What the prompt field holds now. */
  prompt: string;
  /** Puts an idea's brief in the field. Never called while the field holds the user's own words. */
  onPick: (brief: string) => void;
  disabled?: boolean;
};

/** Ready-made briefs to start from. An idea fills an empty field or replaces another unchanged idea. */
export function AdIdeas({ prompt, onPick, disabled = false }: AdIdeasProps) {
  const picked = AD_IDEAS.find((idea) => idea.brief === prompt);
  const ownWords = !picked && prompt.trim().length > 0;

  return (
    <div role="group" aria-labelledby="ad-ideas">
      <p id="ad-ideas" className="text-body-sm text-muted">
        {ownWords ? "Clear the box to use an idea." : "Need an idea?"}
      </p>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:pb-0">
        {AD_IDEAS.map((idea) => (
          <Button
            key={idea.name}
            variant="secondary"
            onClick={() => onPick(idea.brief)}
            aria-pressed={idea === picked}
            disabled={disabled || ownWords}
            className={cn("shrink-0 px-4", idea === picked && "border-mint bg-mint hover:bg-mint")}
          >
            {idea.name}
          </Button>
        ))}
      </div>
    </div>
  );
}
