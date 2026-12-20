import type { Metadata } from "next";
import { Suspense } from "react";
import { createChatAction, signUploadAction } from "@/app/studio/actions";
import { WorkspaceFallback } from "@/app/studio/_workspace-fallback";
import { NewChatForm } from "@/components/studio/new-chat-form";
import { PREVIEW_ACTIONS } from "@/components/studio/modes";
import { EmptyPreview } from "@/components/studio/preview-panel";
import { StudioPanel } from "@/components/studio/studio-panel";
import { Button } from "@/components/ui/button";
import { Barcode } from "@/components/ui/barcode";
import { Crop, Download, Pencil, Type } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { settleVisit } from "@/lib/jobs/visit";
import { studioLimits } from "@/lib/limits";

export const metadata: Metadata = { title: "Studio · AdMuse" };

// Ads are made in after(), inside the request's time limit (lib/jobs/run.ts gives up at 120 s).
export const maxDuration = 150;

async function EmptyStudio() {
  const session = await requireWorkspace();
  await settleVisit(session.workspaceId);
  const limits = await studioLimits(session);
  return (
    <>
      <StudioPanel aria-label="New chat" flushBelowLg>
        <NewChatForm create={createChatAction} signUpload={signUploadAction} limits={limits} />
      </StudioPanel>
      <StudioPanel aria-label="Preview" className="max-lg:hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-5">
          <div className="flex min-h-0 flex-1 items-start gap-3">
            <EmptyPreview className="aspect-[4/5] min-w-0 flex-1" />
            <Barcode orientation="vertical" className="h-48 w-4 shrink-0" />
          </div>
          <div className={PREVIEW_ACTIONS}>
            <Button variant="secondary" icon={Pencil} disabled>Edit</Button>
            <Button variant="secondary" icon={Type} disabled>Headline</Button>
            <Button variant="secondary" icon={Crop} disabled>Resize</Button>
            <Button variant="action" icon={Download} disabled className="col-span-3">Download</Button>
          </div>
        </div>
      </StudioPanel>
    </>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<WorkspaceFallback />}>
      <EmptyStudio />
    </Suspense>
  );
}
