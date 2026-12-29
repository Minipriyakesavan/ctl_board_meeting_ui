// Fold-up cards start closed (17 Dec 2026). Anything that points at something inside one — the
// guided tour, "go to my report" — opens the cards around it (and inside it) first. Clicking the
// card listens to the browser's toggle event, so its Open/Close label stays right. Sets open rather
// than clicking the heading: a click toggles, and closed again a card that was already opening
// (its own #link check), on the live build (22 Dec 2026).
export function reveal(el: Element | null) {
  if (!el) return
  const toggle = (d: Element) => {
    ;(d as HTMLDetailsElement).open = true
  }
  let around = el.closest('details:not([open])')
  while (around) {
    toggle(around)
    around = around.parentElement?.closest('details:not([open])') ?? null
  }
  el.querySelectorAll('details:not([open])').forEach(toggle)
}
