import { redirect } from "next/navigation";

// There is no landing page yet, so home is the studio. Signed out visitors never
// get here: proxy.ts sends them to /sign-in first.
export default function Home() {
  redirect("/studio");
}
