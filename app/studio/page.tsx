import type { Metadata } from "next";
import { Suspense } from "react";
import { createChatAction, signUploadAction } from "@/app/studio/actions";
import { WorkspaceFallback } from "@/app/studio/_workspace-fallback";
import { NewChatForm } from "@/components/studio/new-chat-form";
import { EmptyPreview } from "@/components/studio/preview-panel";
import { StudioPanel } from "@/components/studio/studio-panel";
import { Button } from "@/components/ui/button";
import { Barcode } from "@/components/ui/barcode";
import { Crop, Download, Pencil } from "lucide-react";
import { requireUserId } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";

export const metadata: Metadata = { title: "Studio · AdMuse" };

async function EmptyStudio() {
  const userId = await requireUserId();
  const { maxVariations } = await getUsage(userId);
  return (
    <>
      <StudioPanel aria-label="New chat" flushBelowLg>
        <NewChatForm create={createChatAction} signUpload={signUploadAction} maxVariations={maxVariations} />
      </StudioPanel>
      <StudioPanel aria-label="Preview" className="max-lg:hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-5">
          <div className="flex min-h-0 flex-1 items-start gap-3">
            <EmptyPreview className="aspect-[4/5] min-w-0 flex-1" />
            <Barcode orientation="vertical" className="h-48 w-4 shrink-0" />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" icon={Pencil} disabled>Edit</Button>
            <Button variant="secondary" icon={Crop} disabled>Resize</Button>
            <Button variant="action" icon={Download} disabled className="ml-auto">Download</Button>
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
