---
name: prototype-port
description: Port a screen from an HTML/CSS prototype into pixel-exact React Native by TRANSCRIBING the prototype's CSS property-by-property (never eyeballing a render). Use whenever building or fixing a prototype-driven module/screen to match a design 1:1.
---

# Prototype → React Native, the exact way

The prototype HTML/CSS is the **literal spec.** A screen has hundreds of exact
values (≈30 elements × ~10 props); you get them by **transcribing the CSS**, never
by looking at a rendered screenshot and approximating. Eyeballing catches
gross/structural diffs and silently leaves dozens of small ones wrong — that does
not converge. **Screenshots/renders are for FINAL confirmation only.**

See `CLAUDE.md` → "Building UI from a prototype" for the full rule + conversion table.

## Workflow (do this per screen)

### 1. Extract the exact values with the tool — don't read CSS by eye

```
npm run proto:extract -- <prototype.html> [selectorSubstring]
```

It resolves `:root` variables, computes `color-mix()` → hex/rgba, converts unitless
`line-height` → px, maps `font-weight`/`font-family` → the RN font FILE, and expands
shorthand `padding`/`margin`/`border`. It prints a per-rule property table **and a
paste-ready RN `StyleSheet` stub**. Run it per component (filter by selector) so you
work from exact numbers, not guesses.

### 2. Confirm the foundation once

Before transcribing layout, verify the module `theme.ts` colors/fonts/radii match the
prototype `:root` 1:1 (the extractor's resolved hexes are the source of truth). If a
token drifts, every element drifts.

### 3. Transcribe element by element

For each element in the prototype's markup:

- find its CSS rule(s) (class + any `:root` tokens it uses),
- paste the extractor's stub, then **review every value** against the prototype —
  the tool is an accelerator, not an oracle; confirm each number and color,
- reproduce the **structure** too (which elements are boxes vs flat, nesting,
  separators) — the prototype DOM is the source for that.

### 4. Watch the conversion traps (the tool handles these — verify them)

- unitless `line-height: 1.55` → absolute px (`Math.round(fontSize * 1.55)`).
- `font-weight: 500/600/700` → the font FILE (`Inter_600SemiBold`), **never** `fontWeight`.
- `font-style: italic` → the italic font file (e.g. `InstrumentSerif_400Regular_Italic`).
- `padding: a b c` → explicit `paddingTop/Right/Bottom/Left` (no RN shorthand).
- RN `<Text>` has **no** default margin/line-height — set them; RN `flexDirection`
  defaults to **column** (CSS flex = row) — the stub emits `flexDirection:'row'`.
- `color-mix()` → precomputed hex/rgba (already resolved by the tool).
- `:focus-within`, `:hover`, `box-shadow`, `cursor`, `transition` → handle in state /
  `Touchable` press feedback / `elevation`, or drop (N/A in RN). The tool flags these.

### 5. Carry the project's interaction rules

- Press feedback on every tappable via `@core/components` `Touchable` (mirrors
  `:active`/`:hover`).
- Global `showToast` / `showAlert` / `showConfirm`; native date/time + file pickers;
  always-visible selection affordances that persist on reopen. (See `CONVENTIONS.md`.)

### 6. Confirm LAST, don't derive

Only after the screen is fully transcribed, screenshot the app at the device width and
compare to the prototype render — for confirmation of the finished result, never to
read values off of.

## Definition of done

Every element's every property traces back to a prototype CSS value (you can name the
source rule for any padding/size/color). **"Looks close" is NOT done.**
