import { AppHeader } from "@/components/app-header";

// Signed out pages. proxy.ts lets visitors in here and sends signed in users
// on to /studio, so there is no user to check.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-3 sm:p-4 lg:gap-12 lg:p-6">
      <AppHeader className="shrink-0" />
      <main className="flex flex-1 items-start justify-center pb-6 lg:items-center">{children}</main>
    </div>
  );
}
