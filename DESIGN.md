# Design system: MANI DEVELOPMENT website

Source of truth: **MANI DEVELOPMENT Brand Book v1.0 (26.11.2026)** and the official logo files in `MANI DEVELOPMENT LOGO/`.
Everything below is implemented in `client/app/globals.css` (tokens and utilities), `client/components/brand/Logo.tsx` and `client/components/ui/*`.
Lines marked **(recommendation)** are design decisions the brand book does not cover. The client approved them on 2026-11-26.

## Logo (brand book p.13, 16, 17, 23)

- Use only the official PNG files, copied unchanged into `client/public/brand/`. Never redraw, recolor, stretch or re-space them.
- `<Logo />`: the horizontal lockup. Georgian pages get the Georgian name with the symbol on the right. English and Russian pages get the Latin name with the symbol on the left. The symbol and the name have the same height.
- `<LogoStacked />`: the symbol above the name (footer). `<LogoMark />`: the symbol alone (admin).
- Color via `tone`: `auto` is black on the light theme and white on the dark one; `white` and `gold` are for black bands.
- Each file is a 1400×1400 canvas. The artwork box is clipped in CSS (`CROPS`), so the image itself is never changed. Set the size with the `--h` CSS variable.
- Favicon: `app/icon.svg` places the unchanged gold symbol on black. The app icon is the official gold-on-black file. The social sharing image is `app/og-default.png/route.tsx`.

## Color (brand book p.14–15)

| Token | Value | Use |
|---|---|---|
| `--brand-black` | `#010101` | Black bands, text, primary buttons |
| `--brand-white` | `#FFFFFF` | Cards, fields, logo on black |
| `--brand-gold` / `gold` | `#B5975B` | Lines, rules, large figures, buttons with black text; text **only on black** (7.5:1) |
| `--brand-signal` / `signal`, `focus` | `#FF4403` | Focus rings, current-page marker (non-text, ≥3:1) |
| `--paper` | `#F2F1EC` | Light page background, the off-white of the brand book pages **(recommendation)** |
| `--paper-2`, `--ink-soft`, `--muted`, `--line*` | derived neutrals | All text pairs ≥4.5:1 |

- Gold on light backgrounds is 2.4:1, so on light it is never small text, only lines and figures of 2rem or more.
- `surface-night` turns any block into a black band and flips the whole neutral set (paper, card, ink, muted, line). Components inside it need no changes.
- The dark theme (`[data-theme="dark"]`) is brand black with off-white text and gold accents.
- Status colors (ok, warn, danger, info) exist only for the admin. They are functional, not brand colors.

## Type (brand book p.17)

- **Georgian headings:** AR Archy (self-hosted woff2, weights 200, 400 and 600; `font-display`). It is limited to the Georgian Unicode block.
- **Latin and Cyrillic headings and all body text:** Arial. Arimo is the fallback where Arial isn't installed (Android, Linux); it has the same metrics.
- **Georgian body text:** Noto Sans Georgian **(recommendation)**. Arial has no Georgian letters, and the brand book's backup font, Sylfaen, exists only on Windows.
- Heading styles: `t-display`, `t-h1`, `t-h2`, `t-h3`, each with its own Georgian size, leading and tracking. Other text styles: `t-lead`, `t-eyebrow`, `t-meta`, `t-figure` (gold Arial Bold figures).
- AR Archy is for headings only. Long text, quotes included, uses the body face.

## Shape, line and depth

- Square corners everywhere: Tailwind radius tokens are 0. `rounded-full` is used only for true circles (switch knobs, status dots).
- The brand's line language:
  - `rule-gold`: a short gold rule under major headings.
  - `construction-lines`: diagonal hairlines on black bands (from the brand book's cover and closing page).
  - Thin `line` dividers.
- Shadows only on floating layers (dialogs, popovers, toasts, consent banner). No gradients except photo scrims behind text.

## Components

- Buttons (`components/ui/Button.tsx`):
  - `primary`: black, turns gold with black text on hover.
  - `accent`: gold with black text, turns black on hover.
  - `outline` and `ghost`.
  - `light`: for black bands.
- Fields: a 1px border that becomes an ink border plus a 1px ink ring on focus. The keyboard focus ring is orange-red everywhere.
- Floating WhatsApp and Messenger buttons: square brand-black buttons with a gold hairline (brand colors only, p.21).
- Numbers 01–05 appear only on real sequences (the client journey, brand book p.9).

## Imagery (brand book p.18)

Modern residential and commercial architecture: solid concrete forms, clean lines, real materials, dusk light. The photos in `client/public/images` are stand-ins until the client supplies project photography.
