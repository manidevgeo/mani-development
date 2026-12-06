# Design system: MANI DEVELOPMENT website

Source of truth: **MANI DEVELOPMENT Brand Book v1.0 (26.11.2026)** and the official logo files in `MANI DEVELOPMENT LOGO/`.
Everything below is implemented in `client/app/globals.css` (tokens and utilities), `client/components/brand/Logo.tsx` and `client/components/ui/*`.
Lines marked **(recommendation)** are design decisions the brand book does not cover. The client approved them on 2026-11-26.

## Logo (brand book p.13, 16, 17, 23)

- Use only the official PNG files, copied unchanged into `client/public/brand/`. Never redraw, recolor, stretch or re-space them.
- `<Logo />`: the horizontal lockup: the symbol on the left, the Latin name beside it, at the same height. Every language shows this same Latin logo (the client's decision, 2026-12-03); the Georgian logo files stay in `public/brand` but are not used.
- `<LogoStacked />`: the symbol above the name (footer). `<LogoMark />`: the symbol alone (admin).
- `<BrandLogo />`: the logo the website shows (header, mobile menu, footer, "not found"), controlled in **Admin › Settings › Logo** (2026-12-03): the size in the header and in the footer (60–150% of the standard size), and optionally the client's own files, one for light backgrounds and one for dark ones (footer, Home's photo, dark theme). With no files chosen it is the official `<Logo />`; with one file, that file serves both backgrounds. The admin panel and the favicon always keep the official logo.
- Color via `tone`: `auto` is black on the light theme and white on the dark one; `white` and `gold` are for black bands and photographs.
- Over Home's photograph the header shows the white logo and white links until the page scrolls: the hero marks `<html data-photo-header>` while it is on screen (`Hero.tsx`, `globals.css`).
- Each file is a 1400×1400 canvas. The artwork box is clipped in CSS (`CROPS`), so the image itself is never changed. Set the size with the `--h` CSS variable.
- Favicon: the official symbol (`public/brand/symbol-*.png`, unchanged) cropped close around the M, with no background (`app/icon.svg`): the black M on light browser themes, the white M on dark ones. The phone home-screen icon (`app/apple-icon.png`, 180px) is the black M on white, since iOS fills transparency with black. The social sharing image is `app/og-default.png/route.tsx`.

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

- **Georgian headings:** AR Archy (self-hosted woff2, weights 200, 400 and 600; `font-display`). It is limited to the Georgian Unicode block. Headings and the mobile menu use the regular weight (400), like the Arial headings; the client found the semi-bold too heavy (2026-12-03).
- **Latin and Cyrillic headings and all body text:** Arial. Arimo is the fallback where Arial isn't installed (Android, Linux); it has the same metrics.
- **Georgian body text:** Noto Sans Georgian **(recommendation)**. Arial has no Georgian letters, and the brand book's backup font, Sylfaen, exists only on Windows.
- Heading styles: `t-display`, `t-h1`, `t-h2`, `t-h3`, each with its own Georgian size, leading and tracking. Other text styles: `t-lead`, `t-eyebrow`, `t-meta`, `t-figure` (gold Arial Bold figures).
- AR Archy is for headings only. Long text, quotes included, uses the body face.

## Shape, line and depth

- Square corners everywhere: Tailwind radius tokens are 0. `rounded-full` is used only for true circles (switch knobs, status dots).
- The brand's line language:
  - `rule-gold`: a short gold rule under major headings.
  - Thin `line` dividers: ruled lists (services, process steps, contact details, footer columns).
  - No decorative backgrounds: the diagonal "construction lines" were retired on 2026-12-03 (the client wants a classic look).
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
- `onPhoto` button: a white hairline for a secondary action over a photograph.
- Section rhythm: `section-y` (one vertical padding for every major section). Bands alternate: paper, stone (`paper-2`: featured projects, the closing invitation), black (`surface-night`: testimonials, footer).

## Page structure

- **Home:** photographic hero (h1, two actions, key facts, three stage photos with a pause button) → featured-work slider → services with the working process (the process is the Services page's numbered steps section, read from that page) → featured projects (one lead, two beside it) → about, with the three reasons to choose MANI and the figures → testimonials (black band) → reviews → closing invitation → footer. The order is the admin's (Pages › Home).
- **Inner pages:** `PageIntro` (section name, title and gold rule; the lead opposite the title on wide screens) and their CMS sections.
- **Footer:** the closing invitation on stone (not on Contact or a project page, which end on their own), then black: logo, slogan and one sentence about the company · pages · contact (office, phone, email, hours) · social links (only those set in Settings) · legal line. Columns close up around missing details.
- **Video sections** (client home tours, site visits): a branded poster with a play button; the YouTube or Vimeo player loads only after the visitor presses play.

## Imagery (brand book p.18)

Modern residential and commercial architecture: solid concrete forms, clean lines, real materials, dusk light. The photos in `client/public/images` are stand-ins until the client supplies project photography.

- Hero (`components/sections/home/Hero.tsx`, `SLIDES`): the finished house first, then the drawings and the structure on site. A slow crossfade, no zoom; still for reduced motion. Replace with the client's own photos of one house at each stage when they exist, or with a short muted site video (a poster image first, loaded after the page).
