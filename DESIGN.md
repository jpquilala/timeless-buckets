---
name: CourtVault
description: A private basketball recording workspace in charcoal and orange.
colors:
  canvas: "#1b1c1c"
  rail: "#181919"
  collection: "#2c2d2b"
  control: "#353635"
  field: "#3b3c3b"
  orange: "#ff650b"
  orange-hover: "#ff873d"
  ink: "#efefef"
  muted: "#b1b2b1"
  access: "#dfe0df"
  access-ink: "#282828"
  ready: "#b4d6ae"
  verified-bg: "#334334"
  verified-ink: "#cee5c5"
  pending-bg: "#514229"
  pending-ink: "#f0d5a7"
  focus: "#ff9a5d"
typography:
  display:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "47px"
    fontWeight: 550
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.8px"
  body:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    lineHeight: 1.6
  label:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 550
    lineHeight: 1.3
rounded:
  card: "24px"
  customer: "27px"
  pill: "28px"
  field: "24px"
  modal: "30px"
spacing:
  action-gap: "9px"
  control-inline: "19px"
  grid-gap: "22px"
  customer-gap: "27px"
  desktop-inline: "45px"
  mobile-inline: "22px"
components:
  button-primary:
    backgroundColor: "{colors.orange}"
    textColor: "#1a170e"
    rounded: "{rounded.pill}"
    padding: "13px 19px"
  button-primary-hover:
    backgroundColor: "{colors.orange-hover}"
  button-secondary:
    backgroundColor: "{colors.control}"
    textColor: "#eeeeee"
    rounded: "{rounded.pill}"
    padding: "13px 19px"
  button-subtle:
    backgroundColor: "transparent"
    rounded: "{rounded.pill}"
    padding: "13px 19px"
  button-danger:
    backgroundColor: "#b64b34"
    textColor: "#fff5e9"
    rounded: "{rounded.pill}"
    padding: "13px 19px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "#f0f0f0"
    rounded: "{rounded.field}"
    padding: "13px 16px"
  nav-active:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.rail}"
    rounded: "{rounded.pill}"
    padding: "13px 15px"
  badge-verified:
    backgroundColor: "{colors.verified-bg}"
    textColor: "{colors.verified-ink}"
    rounded: "20px"
    padding: "8px 11px"
  collection-card:
    backgroundColor: "{colors.collection}"
    rounded: "{rounded.card}"
  access-panel:
    backgroundColor: "{colors.access}"
    textColor: "{colors.access-ink}"
    rounded: "{rounded.customer}"
    padding: "27px"
---
# Design System: CourtVault

## Overview
**Creative North Star: "Private courtside workspace"**
CourtVault uses the charcoal canvas, rounded controls and vivid orange selection of the user-supplied mobile workspace reference. Recording names, account identity and access expiry provide the hierarchy across admin and customer screens.

Tonal surfaces separate ordinary work; a pale customer access panel provides the strongest contrast. Photography stays attached to collections and recordings rather than becoming background decoration.

**Key Characteristics:**
- Layered charcoal with chalk text.
- Orange pill actions and persistent navigation selection.
- Rounded recording cards and a pale access summary.

## Colors
Chalk text and layered charcoal support one bright action accent, with pale neutral access information and restrained semantic status colors.

### Primary
- **Court Orange**: primary buttons, brand mark and current admin destination; its lighter hover token keeps selection visible.

### Neutral
- **Graphite Canvas / Charcoal Rail**: the page and persistent navigation.
- **Collection / Control / Field**: recording containers, secondary buttons and form surfaces.
- **Chalk / Muted**: primary text and supporting inventory information.
- **Pale Access / Access Ink**: the customer access panel and receipt surface.

### Secondary
- **Ready / Verified**: recording readiness and approved access; small status dots or chips.
- **Pending**: amber payment or access status chips.
- **Focus**: keyboard outlines.

### Named Rules
**The Orange Destination Rule.** The current admin destination retains an orange fill on hover; mobile navigation expresses the same selection through its moving orange pill.

## Typography
**Display / Body / Label Fonts:** Figtree, ui-sans-serif, system-ui, sans-serif. The same humanist face handles headings and dense account metadata; no separate display or mono family is used.

### Hierarchy
- **Display**: customer collection heading, with the frontmatter desktop role; 37px at 760px, 34px at 520px and 31px at 360px.
- **Headline**: admin page heading; 37px at 1200px, 40px at 1000px, 38px at 760px, 36px at 520px and 33px at 360px.
- **Title**: featured collection title; regular card titles use 16px/550/1.35 on desktop and 21px/500/1.2 at 520px. Customer recording titles use 22px/500.
- **Body**: heading descriptions; operational copy commonly uses 12–13px with 1.7–1.8 line-height.
- **Label**: buttons and compact controls; supplementary badges and metadata commonly use 10–11px. These small sizes describe the shipped density, not a requirement to shrink new content.

Figtree is self-hosted as an embedded variable WOFF2 (weights 300–900) in `public/assets/font.css`. Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree); retain `public/assets/OFL.txt` (SIL Open Font License 1.1) with the font.

## Layout
Desktop uses a fixed 232px rail, an 85px topbar and a main container capped at 1440px with 45px side padding. At 1200px the rail becomes 211px and side padding 28px. The recording grid has three columns, two at 1000px, and one at 520px. The featured first card spans the grid with image and details side by side until 520px.

At 760px the rail becomes a drawer and four destinations move to a floating bottom navigation capped at 475px. Main content reserves 95px beneath it. Phone side padding is 22px, reducing to 17px at 360px. Spacing is component-specific rather than a strict mathematical scale; recurring gaps include 9px for actions, 22px for cards and 27px for the customer layout.

Customer content is capped at 1200px, with a flexible recording column and a 300px access column (275px at 1200px; 255px at 1000px). At 760px the recording and access panel stack. The access panel uses full-width rows at 520px and below. Customer preview images are 2:1 above 760px and 16:9 on smaller screens.

## Elevation & Depth
Ordinary cards use tonal separation and 1px borders rather than shadows. Overlays and floating controls lift above the canvas.

**Shadow Vocabulary**
- Modal: `0 22px 80px #0009`.
- Mobile bottom navigation: `0 12px 35px #0009`.
- Upload progress overlay: `0 18px 50px #0008`.
- Toasts: `0 10px 40px #0007`.

## Shapes
Rounded containers use the card, customer and modal radii above; pill buttons use 28px and fields 24px. Avatars and icon buttons are circular. Collection imagery clips to the card boundary; dividers and restrained 1px outlines separate dense information. The mobile navigation container has a 40px radius and its moving selection 35px.

## Components
- **Buttons — tactile pills.** Primary orange, secondary charcoal, transparent subtle and solid danger variants share compact padding and a 46px minimum height. Primary hover uses the lighter orange; secondary hover uses `#454644` and `#737572` border. Disabled buttons have 0.5 opacity and a wait cursor. Keyboard focus is a 2px focus-color outline offset 4px; pressed buttons have no separate color override.
- **Navigation — persistent selection.** Desktop items are at least 49px high. Active orange remains visible on hover. Mobile items are at least 53px high, with an orange indicator translating over 0.35s; drawer opening hides bottom navigation.
- **Chips — compact status.** Verified green, pending amber and gray variants use 20px corners and 8px 11px padding. Text and icon accompany status color; they are informational, without hover or pressed behavior.
- **Collection cards — image-led records.** The featured card pairs a large cover and title; subsequent cards use compact inventory details. Images rest at brightness 0.82/saturation 0.65, then brighten and scale to 1.025 on cover hover. Open controls provide the action; card bodies are not standalone buttons.
- **Inputs — rounded charcoal fields.** Modal fields have a 48px minimum height, 13px 16px padding and a 1px `#5a5b59` border. Textareas use 23px corners. Mobile modal field text rises to 16px. Focus outline offset is 2px within modals; errors appear through feedback rather than an invented invalid-field color.
- **Access panel — a pale account summary.** Expiry and approved identity are grouped beneath collection access. Desktop is sticky at 25px; phone is in flow. On narrow phones, divider-separated expiry and identity occupy full-width rows.
- **Dialogs and feedback — focused overlays.** Dialogs are 500px wide, constrained to the viewport, with internal scrolling, 29px padding and 30px corners. Toasts use pale neutral or error peach (`#f5cab8` on `#652c19`). The backdrop uses `#0c100ddd`.

Transitions are generally 0.18s for control color/background/borders, with `cubic-bezier(0.22, 1, 0.36, 1)` for movement. Reduced motion removes transitions and animations.

Legacy demo photos retained in `server/covers/` from Unsplash (photo IDs `1546519638-68e109498ffc`, `1519861531473-9200262188bf`, `1504450758481-7338eba7524a`) are unused illustrative assets, not recordings or customer content. Existing JPEG origins are embedded. Current collection covers and recording thumbnails are frames extracted from originals by FFmpeg, with a neutral fallback when no frame is available. Cached frames remain private and never change the original video. Collection covers remain behind authenticated `/api/collections/:id/cover` routes; recording thumbnails also use protected API routes. Keep the bundled recording visibly labeled synthetic. The user-supplied charcoal/orange mobile app image is the design authority; the prior seed is not a catalog-world selection.

## Do's and Don'ts
### Do:
- **Do** use #ff650b for primary actions and the current admin destination.
- **Do** retain the 2px #ff9a5d keyboard outline and reduced-motion override.
- **Do** keep the customer access summary in full-width rows at 520px and below.
- **Do** preserve font licensing, stock-photo provenance and the synthetic recording label.

### Don't:
- **Don’t** restore the superseded white canvas and terracotta action palette.
- **Don’t** remove the selected orange state on navigation hover.
- **Don’t** treat illustrative stock photography as customer recordings or expose protected cover URLs as public assets.
