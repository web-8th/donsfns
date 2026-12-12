# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Package Manager

Always use **pnpm**. Never use `npm` or `yarn`. Two lockfiles exist (`pnpm-lock.yaml` and `package-lock.json`) — pnpm-lock.yaml is authoritative.

## Commands

```bash
pnpm dev       # development server
pnpm build     # production build
pnpm lint      # ESLint (eslint-config-next/core-web-vitals + typescript)
pnpm format    # Prettier — formats all files
```

## Code Style

Prettier is enforced via `.prettierrc`. Key non-default settings:

- `printWidth: 90` (not 80)
- `singleQuote: true` and `jsxSingleQuote: true`
- `endOfLine: "lf"` — always LF, even on Windows
- Import order is auto-sorted by `@ianvs/prettier-plugin-sort-imports`:
  1. `react` and `react-*`
  2. Third-party packages
  3. `@/components/*`
  4. `@/hooks/*`
  5. `@/utils/*`
  6. Relative imports

Run `pnpm format` after edits rather than sorting imports manually.

## Tailwind v4

There is no `tailwind.config.js`. Tailwind v4 is configured entirely via PostCSS (`postcss.config.mjs`). All theme customization (colors, dark mode, animations) lives in `app/globals.css` using `@theme inline` CSS variables. Do not create a `tailwind.config.js`.

## Environment Setup

Copy `.env.example` to `.env.local` and fill in:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=
```

Both must be set or the Supabase client will log warnings and auth will fail.

## Architecture Patterns

**Context + Hooks**: Contexts in `contexts/` define providers; custom hooks in `hooks/` consume them. Components call `useAuth()`, `useToast()` — never import contexts directly.

**Types**: All TypeScript interfaces live in `lib/types/` (per-feature files). Import via the barrel: `import { AuthContextType } from '@/lib/types'`.

**Shadcn UI**: All 40+ components are pre-installed in `components/ui/`. Do not recreate them — import from there directly.

**Path alias**: `@/` maps to the project root. Use it for all non-relative imports.

## Branch & PR Conventions

Use prefixed branches: `feature/*`, `fix/*`, `chore/*`.

## Don's Fences & Services — Project Notes

**UI Rules**

- Use shadcn/ui components for everything — buttons, cards, forms, navigation, etc.
- Never use raw HTML elements where a shadcn component exists
- Use the existing <Text> component for all text rendering
- Icons inside a `<Button>`: never add `mr-*`, `ml-*` or padding to space the icon from
  the label. shadcn's Button already sets the gap between them

**Images**

- All client images are in `/public`
- First two images are portrait photos of Don — use in hero/about with editorial
  layout (side-by-side or text beside image), never as full-width background banners
- Use `object-fit: cover` with fixed height for portrait images, preserve framing
- Remaining images go in the Gallery page and homepage sections

**Placeholders**

- Leave [PHONE], [EMAIL], [SERVICE_AREAS] as literal placeholders in the copy
- Use Next.js <Image> for all images with proper alt text
