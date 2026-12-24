/**
 * One tab stop for a row of many small items (the tokens of a reply, say). Tab enters
 * the row, the left and right arrows move along it, and each item's explanation shows
 * while it has the focus. Items are the children marked `data-rove`; the explanation is
 * their `aria-label`.
 */
import { hideTip, showTip } from "./tooltip";

export function rove(node: HTMLElement): { destroy: () => void } {
  const items = (): HTMLElement[] => [...node.querySelectorAll<HTMLElement>("[data-rove]")];

  function sync(): void {
    const all = items();
    if (all.length > 0 && !all.some((el) => el.tabIndex === 0)) all[0].tabIndex = 0;
  }

  function onKey(e: KeyboardEvent): void {
    const all = items();
    const at = all.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? at + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? at - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? all.length - 1
              : null;
    if (to === null) return;
    e.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
  }

  function onFocus(e: FocusEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-rove]");
    if (!el) return;
    for (const other of items()) other.tabIndex = other === el ? 0 : -1;
    const box = el.getBoundingClientRect();
    showTip({ clientX: box.left, clientY: box.bottom - 6 }, el.getAttribute("aria-label") ?? "");
  }

  const watcher = new MutationObserver(sync);
  watcher.observe(node, { childList: true, subtree: true });
  sync();
  node.addEventListener("keydown", onKey);
  node.addEventListener("focusin", onFocus);
  node.addEventListener("focusout", hideTip);
  return {
    destroy() {
      watcher.disconnect();
      hideTip();
    },
  };
}
