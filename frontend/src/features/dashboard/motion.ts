import { format, parseISO } from "date-fns";

/** Charts skip their animation when the user prefers reduced motion. */
export function animationsOn(): boolean {
  return (
    typeof window.matchMedia !== "function" ||
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function monthLabel(month: string, long = false): string {
  return format(parseISO(`${month}-01`), long ? "MMM yyyy" : "MMM");
}
