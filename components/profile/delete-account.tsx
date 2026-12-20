"use client";

import { useClerk, useReverification } from "@clerk/nextjs";
import { isReverificationCancelledError } from "@clerk/nextjs/errors";
import { Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Team = { id: string; name: string };
type Result = { error: string } | { deleted: true };

type DeleteAccountProps = {
  /** Null when Clerk couldn't say which teams are affected. */
  teams: { alone: Team[]; noAdmin: Team[] } | null;
  /** The server action. It may first ask for an identity check, which useReverification() shows. */
  remove: (typed: string, teams: string[]) => Promise<unknown>;
};

function names(teams: Team[]): string {
  return new Intl.ListFormat("en").format(teams.map((team) => team.name));
}

export function DeleteAccount({ teams, remove }: DeleteAccountProps) {
  const { signOut } = useClerk();
  const checkedRemove = useReverification(remove);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  // Not a transition: signing out changes the page, and that would wait for the transition to end.
  const [deleting, setDeleting] = useState(false);
  const fieldId = useId();

  function close() {
    setAsking(false);
    setTyped("");
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (typed !== "DELETE" || !teams) return;
    setError(undefined);
    // Closed first, or Clerk's window for the identity check opens behind it.
    close();
    setDeleting(true);
    try {
      const result = (await checkedRemove("DELETE", teams.alone.map((team) => team.id))) as Result;
      if ("deleted" in result) {
        // The session is already gone in Clerk. This clears it from the browser, and a reload asks to sign in.
        // It stays on "Deleting" until the page changes.
        return await signOut({ redirectUrl: "/sign-in" }).catch(() => window.location.reload());
      }
      setError(result.error);
    } catch (caught) {
      if (!isReverificationCancelledError(caught)) setError("That didn't go through. Try again.");
    }
    setDeleting(false);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-2">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="font-display text-nav">Delete account</h2>
        <p className="text-body-sm text-muted">
          {teams ? "Removes your chats, images and account for good." : "This isn't available right now. Reload the page to try again."}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-body-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <Button variant="secondary" icon={Trash2} disabled={!teams} loading={deleting} onClick={() => setAsking(true)} className="border-danger text-danger">
        {deleting ? "Deleting" : "Delete account"}
      </Button>

      {asking && teams && (
        <Dialog title="Delete your account?" onClose={close}>
          <form onSubmit={confirm} className="flex flex-col gap-4">
            <ul className="list-disc space-y-2 pl-5 text-body-sm">
              <li>Your personal chats, photos and ads are deleted for good.</li>
              <li>A Pro plan ends now, without a refund.</li>
              {teams.alone.length > 0 && (
                <li>
                  Nobody else is in <strong className="font-medium">{names(teams.alone)}</strong>, so {teams.alone.length === 1 ? "that team is" : "those teams are"} deleted too, with all chats.
                </li>
              )}
              {teams.noAdmin.length > 0 && (
                <li>
                  <strong className="font-medium">{names(teams.noAdmin)}</strong> will have no admin. A Team plan there won&apos;t renew.
                </li>
              )}
              <li>Chats you wrote in a team with other members stay with the team.</li>
            </ul>
            <label htmlFor={fieldId} className="text-body-sm">
              Type <strong className="font-medium">DELETE</strong> to confirm
            </label>
            <Input id={fieldId} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
            <div className="mt-2 flex justify-end gap-3">
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={typed !== "DELETE"}>
                Delete account
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
