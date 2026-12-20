"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Each tab has its own open team, but tabs share one session cookie, which follows
 * the tab in focus. Coming back to a tab puts its team back in the cookie, then
 * shows what teammates added meanwhile. It sits in the studio's layout, so it keeps
 * working when a chat shows as not found.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const { getToken } = useAuth();

  useEffect(() => {
    let current = true;
    let busy = false;
    // Focus and visibilitychange often arrive together, so one refresh answers both.
    async function refresh() {
      if (busy || !document.hasFocus()) return;
      busy = true;
      await getToken({ skipCache: true }).catch(() => null);
      busy = false;
      if (current && document.hasFocus()) router.refresh();
    }
    const onReturn = () => void refresh();
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      current = false;
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [router, getToken]);

  return null;
}
