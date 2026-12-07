# Leftly accessibility

## Part 1: visual accessibility (LFT-086)

- **Contrast.** The app is dark only. `tests/contrast.test.ts` computes WCAG contrast for the text colors in `tailwind.config.js` against the lightest point of every surface (page, glass, shell, accent shell, and the mint hero with its corner glow) and fails below 4.5:1. Small label text (`text-slate-500`) and the input placeholder were lightened to pass; hero captions that used a translucent `cyan-100/70-90` now use the solid color. Add new text colors or surfaces to that test.
- **Focus ring.** One rule at the end of `src/index.css` draws a 3px mint outline with a dark gap on `:focus-visible` for links, buttons, inputs, selects, textareas, summaries and tabindex elements, so it shows for keyboard focus and not for taps. Inside clipping containers (chip scrollers, `overflow-hidden` cards, the tab bar) the ring is drawn inside the control so it is never cut off.
- **Tap targets.** Phone controls are at least 44x44 CSS px: chips, pills, row action buttons, tab bar items, the spending card, filter chips and small text links. Text links use `.leftly-hit-text` (44px box pulled back with negative margins, so the layout barely changes).
- **Reduced motion.** The intro splash, overlays, snackbar and screen transitions already honor `prefers-reduced-motion`; nothing needed changing.
- **Left alone on purpose.** Inline links inside a sentence (Help: Privacy Policy, Support) which WCAG 2.5.8 exempts; disabled controls (contrast and size are exempt); the visually hidden file input (the visible button opens it); decorative or redundant text; the Leftly mark and splash artwork.
