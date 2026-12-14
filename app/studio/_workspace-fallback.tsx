import { StudioPanel } from "@/components/studio/studio-panel";
import { Skeleton } from "@/components/ui/skeleton";

/** What the conversation and preview look like while the chat loads. */
export function WorkspaceFallback() {
  return (
    <>
      <StudioPanel aria-label="Loading conversation" aria-busy flushBelowLg>
        <Skeleton className="h-8 w-64 rounded-full" />
        <div className="mt-6 grid gap-6">
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-36 max-w-lg rounded-lg" />
        </div>
      </StudioPanel>
      <StudioPanel aria-label="Loading preview" aria-busy className="max-lg:hidden">
        <Skeleton className="aspect-[4/5] w-full rounded-lg" />
      </StudioPanel>
    </>
  );
}
