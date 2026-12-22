// Checks a deployed AdMuse from the outside, as a visitor sees it. It reads
// public addresses only, needs no secrets and changes nothing.
//
//   npm run check:launch -- https://example.com          before opening: sign-up is invite only
//   npm run check:launch -- https://example.com --open   once anyone may sign up

import { z } from "zod";

const TIMEOUT_MS = 15_000;
const site = process.argv.slice(2).find((arg) => /^https?:\/\//.test(arg))?.replace(/\/$/, "");
const open = process.argv.includes("--open");
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** Never follows a redirect, because where it points is what gets checked. */
async function get(url: string): Promise<{ status: number; to: string; headers: Headers; text: string }> {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  return { status: response.status, to: response.headers.get("location") ?? "", headers: response.headers, text: await response.text() };
}

async function pages(origin: string) {
  await Promise.all([
    ...["/", "/pricing", "/privacy", "/terms", "/sign-in", "/sign-up", "/robots.txt", "/sitemap.xml"].map(async (path) => {
      const { status } = await get(origin + path);
      check(`${path} opens for a visitor`, status === 200, `${status}`);
    }),
    ...["/studio", "/profile", "/design-system"].map(async (path) => {
      const { status, to } = await get(origin + path);
      check(`${path} sends a visitor to sign in`, status === 307 && new URL(to, origin).pathname === "/sign-in", `${status}`);
    }),
    ...[undefined, "Bearer ", "Bearer undefined"].map(async (authorization) => {
      const response = await fetch(`${origin}/api/cron/sweep`, { headers: authorization ? { authorization } : {}, signal: AbortSignal.timeout(TIMEOUT_MS) });
      check(`the sweep refuses ${authorization ? `"${authorization}"` : "a call without a secret"}`, response.status === 401, `${response.status}`);
    }),
  ]);
}

async function addresses(origin: string) {
  const [home, robots, sitemap] = await Promise.all(["/", "/robots.txt", "/sitemap.xml"].map((path) => get(origin + path)));
  check("robots.txt names this address", robots!.text.includes(`Sitemap: ${origin}/sitemap.xml`));
  const listed = [...sitemap!.text.matchAll(/<loc>([^<]+)/g)].map((match) => match[1]!);
  check("every address in the sitemap is this one", listed.length > 0 && listed.every((url) => new URL(url).origin === origin), listed[0]);
  const image = home!.text.match(/property="og:image" content="([^"]+)/)?.[1] ?? "";
  check("the preview picture has this address", image.startsWith(`${origin}/`), image);

  const { headers } = home!;
  check("other sites can't show it in a frame", headers.get("content-security-policy")?.includes("frame-ancestors 'none'") ?? false);
  check("the other two security headers are there", headers.get("x-content-type-options") === "nosniff" && headers.get("referrer-policy") === "strict-origin-when-cross-origin");

  const { protocol, host } = new URL(origin);
  check("the address is https", protocol === "https:");
  const www = await get(`${protocol}//www.${host}/`).catch(() => null);
  check("www redirects here", www !== null && [301, 307, 308].includes(www.status) && new URL(www.to, origin).origin === origin, www ? `${www.status}` : "no answer");
}

async function legal(origin: string) {
  await Promise.all(
    ["/privacy", "/terms"].map(async (path) => {
      const { text } = await get(origin + path);
      check(`${path} has no gaps left to fill in`, text.length > 0 && !text.includes("TO FILL IN"));
    }),
  );
}

const flag = z.object({ enabled: z.boolean() });
const environment = z.object({
  auth_config: z.object({ test_mode: z.boolean() }),
  display_config: z.object({ instance_environment_type: z.string(), privacy_policy_url: z.string().nullable(), terms_url: z.string().nullable() }),
  user_settings: z.object({
    actions: z.object({ delete_self: z.boolean(), create_organization: z.boolean() }),
    sign_up: z.object({ mode: z.string(), captcha_enabled: z.boolean(), legal_consent_enabled: z.boolean() }),
    restrictions: z.object({ block_email_subaddresses: flag, block_disposable_email_domains: flag }),
    social: z.record(z.string(), flag),
  }),
  organization_settings: z.object({ enabled: z.boolean(), max_allowed_memberships: z.number(), actions: z.object({ admin_delete: z.boolean() }) }),
  commerce_settings: z.object({ billing: z.object({ user: flag, organization: flag }) }),
});

/** Clerk serves an app's settings to every visitor's browser, so they can be read here too. */
async function clerk(origin: string) {
  const key = (await get(`${origin}/sign-in`)).text.match(/pk_(?:live|test)_[A-Za-z0-9+/=]+/)?.[0] ?? "";
  check("it uses Clerk's production key", key.startsWith("pk_live_"), key.slice(0, 8) || "no key found");
  if (!key) return;
  const api = Buffer.from(key.split("_")[2]!, "base64").toString().replace(/\$$/, "");
  const { auth_config, display_config, user_settings, organization_settings, commerce_settings } = environment.parse(JSON.parse((await get(`https://${api}/v1/environment`)).text));
  const { actions, sign_up, restrictions, social } = user_settings;

  check("Clerk: a production instance, without test codes", display_config.instance_environment_type === "production" && !auth_config.test_mode);
  check(`Clerk: sign-up is ${open ? "open to everyone" : "invite only"}`, sign_up.mode === (open ? "public" : "restricted"), sign_up.mode);
  check("Clerk: bot protection is on", sign_up.captcha_enabled);
  check("Clerk: disposable addresses are blocked", restrictions.block_disposable_email_domains.enabled);
  check("Clerk: subaddresses are blocked", restrictions.block_email_subaddresses.enabled);
  check(
    "Clerk: sign-up asks for consent to our two pages",
    sign_up.legal_consent_enabled && display_config.privacy_policy_url === `${origin}/privacy` && display_config.terms_url === `${origin}/terms`,
  );
  check("Clerk: its own Delete account button, which skips our cleanup, is off", !actions.delete_self);
  check("Clerk: admins can't delete a team, which also skips it", !organization_settings.actions.admin_delete);
  check("Clerk: nobody can create a team in the beta", organization_settings.enabled && !actions.create_organization);
  const providers = Object.keys(social).filter((name) => social[name]!.enabled);
  check("Clerk: Google is the only other way to sign in", providers.join() === "oauth_google", providers.join());
  const { user, organization } = commerce_settings.billing;
  check("Clerk: billing is off in the beta", !user.enabled && !organization.enabled);
}

async function main() {
  if (!site) throw new Error("Give the address: npm run check:launch -- https://example.com");
  const { origin } = new URL(site);
  for (const part of [pages, addresses, legal, clerk]) {
    await part(origin).catch((error: unknown) => check(`the ${part.name} part finished`, false, error instanceof Error ? error.message : "unknown error"));
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The check stopped on an unknown error.");
  process.exitCode = 1;
});
