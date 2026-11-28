# Techniact design system

## Identity and color

| Token | Value | Use |
| --- | --- | --- |
| Navy | `#07152F` | Hero, footer and dashboard sidebar |
| Ink | `#10213F` | Headings and primary text |
| Muted | `#516078` | Body copy, labels and secondary information |
| Blue | `#1754DA` | Primary calls to action, focused content and links |
| Dark blue | `#123DAD` | Primary hover and active affordances |
| Teal | `#4DE1E4` | Accents against navy |
| Pale blue | `#F5F8FD` | Secondary sections, backgrounds and empty states |
| Border | `#DDE5F0` | Controls, cards and separators |

## Typography and layout

Self-hosted Inter Variable with system fallbacks. The homepage hero ranges from 51 to 96 px. Standard page titles use 38 to 66 px, section titles use 29 to 47 px, portal titles use 30 to 42 px, and body copy uses 13 to 17 px. Compact uppercase labels use 11 px with additional tracking.

Public pages use a 1248 px maximum content width with 48 px desktop gutters and 17 px mobile gutters. Public sections use 69 px vertical padding on desktop and 41 px on mobile. Cards have 13 px corners and 16 to 22 px inset spacing. The layout collapses three-column card grids and two-column detail views to a single column on small screens.

## Interaction

- Primary buttons use blue with white text. Secondary actions use an outline against white and a tinted surface against navy.
- Status labels combine text and color. Changes appear in histories and durable notifications. Network actions show busy states and toast feedback.
- The dashboards share a sidebar, a top bar, a content title, responsive metric cards, and scrollable table regions. Mobile navigation can be opened with the menu button and dismissed with Escape.
- Semantic landmarks, visible focus, paired labels, native dialogs, and limited motion support keyboard use and reduced-motion preferences. Charts include text alternatives through accessible labels.

## Artwork

The homepage uses [hero.webp](../client/public/media/hero.webp), created with the built-in ImageGen tool and converted to WebP for delivery. The Techniact logomark uses a two-piece geometric T in navy, teal and white. It doubles as the favicon. Team profiles display uploaded photos or initials when no photo is attached.

ImageGen prompt

> Use case: product-mockup. Asset type: landscape website hero, approximately 3:2. Create an exceptionally premium photorealistic 3D editorial render for a global technology consultancy. Massive flowing spatial wave made from dozens of precisely spaced thin fiber-optic filaments, fluid concentric lines in vivid electric blue, lavender indigo and selective bright cyan. The wave originates beyond lower left, sweeps upward around a dark torus-shaped hollow at right center, and dissolves into tiny blue pinpoints at upper right. Close-up dramatic scale, bright cobalt inner contours and deep inky navy backdrop, dark tidy edges, black-blue left third gently fades so site copy can overlay. Crisp fine optical details, beautifully controlled high contrast, contemporary graphic art direction, visually simple in silhouette. No text, logos, watermark, graphics, people or interface. Provide full bleed artwork.
