# iffyverse design system

Dark, cinematic, creator-first. All tokens live in `src/app/globals.css`; components use the
utilities below instead of one-off colours so the identity stays consistent.

## Colour

| Token | Value | Use |
|---|---|---|
| `zinc-950` (midnight) | `#08081a` | App background, theme colour |
| `zinc-900` | `#13142a` | Cards, menus |
| `zinc-800` / `700` | `#1f2035` / `#34354f` | Raised surfaces, borders |
| `zinc-500` / `400` | `#8a8bab` / lighter | Secondary / meta text |
| `brand-*` (violet) | 50–950 scale, `brand-500` primary | Primary actions, active states |
| `signal` / `signal-strong` | `#22d3ee` / `#3b82f6` | Secondary accent, progress, "live" |
| `blush` | `#f472b6` | Likes, highlights |
| `lilac` | soft lavender | Gradients |

The zinc scale is remapped to "midnight", so existing `zinc-*` classes adopt the identity.

### Light and dark themes

Components are written once, in the dark vocabulary (`<html class="dark">` stays on so `dark:` variants always apply).
The light theme is a token swap under `html[data-theme="light"]` in `globals.css`:

- Neutrals flip by role: `zinc-950` is always the page, `zinc-900` the card, `zinc-500` meta text, `zinc-100` body text.
- `white` means "ink on the surface" (headings, `border-white/10` hairlines, `bg-white/[0.06]` washes) and becomes near-black in light.
- `snow` is always white. Use `text-snow` for text on violet/red fills, on video and on `bg-black/*` scrims.
- `black` is always black: use it only for scrims over media. For inset panels use `bg-zinc-950/40`, which flips.
- `brand-200/300/400`, `signal`, `blush` and the light red/amber text steps are darkened in light mode so text keeps AA contrast.

The preference (`light`, `dark` or `system`; default dark) is stored in `localStorage["iffy-theme"]`. A small script in
`layout.tsx` applies it before first paint; `components/theme.tsx` provides `ThemeToggle` and `ThemePicker` (Settings → Appearance).

**Contrast rule:** on midnight backgrounds use `text-brand-300` or `text-brand-200` for violet text and links.
`brand-600`/`700` are for fills only; as text they fall below WCAG AA.

## Shape, depth, motion

- Radii: `--radius-card` 1.25rem, `--radius-control` 0.875rem.
- Shadows: `--shadow-card`, `--shadow-raised`, `--shadow-glow` (primary buttons).
- Motion: `--ease-out-soft`, `--dur-fast`, `--dur-base`, `animate-fade-up`, `animate-shimmer`.
  A `prefers-reduced-motion` override disables animations and transitions; video previews don't autoplay.
- Focus: a global `:focus-visible` outline in `brand-400`.

## Utilities

| Class | Purpose |
|---|---|
| `btn`, `btn-primary`, `btn-secondary`, `btn-ghost` | Buttons (44px min target) |
| `input`, `label` | Form controls |
| `card`, `card-interactive` | Surfaces; interactive adds hover lift and border glow |
| `hero` | Feature panels with violet/cyan radial gradients |
| `chip`, `chip-active` | Filters and tabs (use `aria-current` on links) |
| `eyebrow` | Small uppercase section labels |
| `text-gradient` | Violet→cyan display text |
| `media` | Rounded black container for video and images |
| `skeleton` | Loading shimmer |

## Components (`src/components`)

- `ui.tsx`: `Logo`, `PageHeader`, `EmptyState` (with `icon`), `Avatar`, `Badge`, `Skeleton`, `FormError`.
- `nav.tsx`: `SideNav` (gradient active bar), `BottomNav` (Studio pill), `BellLink`.
- `discover.tsx`: `MediaGrid` (masonry plus dialog), `ClipRail`, `CreatorCard`, `PreviewVideo`.
- `post-card.tsx`: post with overflow menu, `ShareButton`, save, like and comment.

## Layout

- Shell: 16rem sidebar at `md+`, sticky blurred header plus bottom nav on mobile (safe-area aware).
- Content max width 90rem; feed has an `xl` right rail.
- Checked at 360, 390, 768, 1024, 1440 and 1920px.

## Honesty rules

- No mock content: empty states explain how to fill them.
- AI progress shows real states only (planning, rendering, done, failed). No fake percentages.
- Landing-page artwork is labelled as an illustration and never presented as real output.
