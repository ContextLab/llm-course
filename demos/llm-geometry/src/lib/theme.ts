/**
 * Light and dark theme, shared with the other course demos: the choice is stored in
 * localStorage under "theme", and `data-theme` on <html> picks the colors in
 * demos/shared/css/demo-styles.css.
 *
 * CSS follows the attribute by itself. Drawings made in JavaScript (the matrix
 * heatmaps, the 3-D sphere, exported pictures) subscribe to `theme` and read the
 * current colors with `cssColor`.
 */
import { writable } from "svelte/store";

export type Theme = "dark" | "light";
const KEY = "theme";

function initial(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // storage blocked: the theme still works for this visit
  }
}

export const theme = writable<Theme>(initial());

// The attribute is set before subscribers added later run, so `cssColor` always
// reads the colors of the theme they were told about.
theme.subscribe((t) => {
  if (typeof document !== "undefined") document.documentElement.setAttribute("data-theme", t);
});

export function toggleTheme(): void {
  theme.update((t) => {
    const next: Theme = t === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // storage blocked
    }
    return next;
  });
}

/** Resolve a CSS color (for example "var(--orange)") to [r, g, b], each 0 to 255. */
export function cssColor(value: string, fallback: [number, number, number]): [number, number, number] {
  if (typeof document === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const found = getComputedStyle(probe).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  probe.remove();
  return found ? [Number(found[1]), Number(found[2]), Number(found[3])] : fallback;
}
