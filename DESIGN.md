# DESIGN.md — TQ ACADEMY Design System

## 1. Brand Character & Direction
**TQ ACADEMY** is a Vietnamese practical training academy (**Trung tâm Đào tạo Thực chiến**) with fixed class schedules, live instructor mentoring, post-session video recordings, structured course documents, and automated Gmail academic notices.

- **Aesthetic:** Contemporary Editorial Academy (warm archival paper, Swiss hairline grids, real 35mm documentary photography, authoritative Oxford Navy, restrained Academic Emerald).
- **Anti-Slop Rules (Unslop + Hallmark + Taste):**
  - No purple/cyan SaaS gradients, no glowing blobs, no emoji labels, no `"New ✨"` badges, no pulsing animations, no rounded-full SaaS pill buttons, no generic 4-identical-icon-box grids.
  - Every visual element earns its space; photography is natural daylight documentary (`hero-studio.jpg`, `classroom-session.jpg`, `library-materials.jpg`).
  - Zero banking/deposit/QR/SMM/agency wording anywhere in the UI.

## 2. Color Tokens
| Role | Hex | Usage |
|---|---|---|
| Paper Canvas | `#FAF9F6` | Primary page background across `/`, `/academy`, `/documents`, `/login` |
| Elevated Surface | `#FFFFFF` | Cards, course rows, document tables, auth card |
| Subtle Surface | `#F1EFEA` | Secondary bands, hover rows, tags |
| Hairline Rule | `#E5E4DE` | `1px` borders, dividers, table rules |
| Primary Ink / Brand | `#0B213F` | Oxford Navy — headings, primary buttons, footer surface |
| Primary Hover | `#183755` | Hover state for Oxford Navy buttons |
| Secondary Ink | `#505A66` | Body copy, captions, metadata (contrast >= 5.5:1 on `#FAF9F6`) |
| Academic Accent | `#1A8742` | Academic Emerald — restrained accent lines, status dots, active states |
| Accent Hover | `#146B34` | Hover state for emerald actions |
| On-Dark Ink | `#FFFFFF` | Explicit inline/allowlisted white text on `#0B213F` surfaces |

## 3. Typography (Vietnamese-Native — Zero Broken Diacritics)
- **Editorial Display / Headings:** `Lora` (`next/font/google`, subsets `['latin', 'vietnamese']`, weights `400, 500, 600, 700`, CSS variable `--font-lora`).
  - **Never use `Georgia` for Vietnamese headings** (Windows `Georgia` breaks precomposed Vietnamese accents like `ố`, `ệ`, `ở`).
  - Use `tracking-tight` (`-0.02em`), `leading-[1.1]` on hero H1 and `leading-[1.15]` on section H2s.
- **UI / Body / Tables:** `Inter` (`next/font/google`, subsets `['latin', 'vietnamese']`, `--font-inter`).
  - Always apply `tabular-nums` on counts, dates, lesson totals, and schedules.
- **Eyebrows:** `11px` (`0.6875rem`), `font-semibold`, `uppercase`, `tracking-[0.14em]`, paired with a thin `24px × 1px` `#1A8742` leading rule.

## 4. Layout, Spacing & Radius
- Container: `max-w-[1424px] mx-auto px-5 sm:px-8 lg:px-12`.
- Spacing scale: `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80 / 96 px`.
- Radii: crisp architectural corners — `rounded-md` (`6px`) for buttons & inputs, `rounded-lg` (`8px`) for framed photography and primary panels. Never `rounded-full` for primary buttons.
- Responsive: zero horizontal overflow from `320px` to `1536px`.

## 5. Motion & Interaction Craft (Emil Kowalski Principles)
- **Purposeful & Fast:** `150ms–200ms` `ease-out` transitions for color, border, and arrow nudges (`group-hover:translate-x-0.5`).
- **Tactile Press:** `active:scale-[0.98]` on primary/secondary buttons so clicks feel physically responsive.
- **Zero Layout Shift:** Never animate width/height/font-size on scroll or mount; only `transform` and `opacity`.
- **Accessibility:** Visible `focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B213F]` on all interactive elements; full `prefers-reduced-motion: reduce` compliance.
