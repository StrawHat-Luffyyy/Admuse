/** Tailwind's lg, where the studio shows its columns side by side. Only for event handlers, in the browser. */
export function isDesktop(): boolean {
  return window.matchMedia("(min-width: 64rem)").matches;
}
