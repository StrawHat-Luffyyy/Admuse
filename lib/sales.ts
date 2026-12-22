// Whether Pro and Team can be bought. Server only: the browser never sees
// SALES_OPEN, so components get the answer as a prop.

/**
 * Open on Clerk's test keys, where nobody really pays. In production only
 * SALES_OPEN=true opens it, so forgetting the setting sells nothing.
 */
export function salesOpen(): boolean {
  const set = process.env.SALES_OPEN?.trim();
  if (set) return set === "true";
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") ?? false;
}
