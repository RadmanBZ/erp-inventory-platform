# ADR 0007: English and Persian (RTL) without an i18n framework

**Status:** accepted

## Context
The UI must work in English and Persian, with a proper right-to-left layout on laptop and phone,
and switch instantly without a reload. Amounts, SKUs, dates and document numbers must stay readable
in both languages, and numbers stay in Western digits by product decision.

## Decision
- English source strings are the keys: `t('Stock levels')`, `t('Due {date}', { date })`. A missing
  Persian entry falls back to English, so a raw key is never shown. The dictionary is one file,
  `apps/web/src/lib/fa.ts`.
- `t()` is a plain function, not a hook, so it also works in column definitions and helpers.
  `tr()` translates values that may be data (enum labels, categories) and passes anything else through.
- The provider remounts the tree on a language change, which re-renders every string in one pass.
  React Query's cache lives outside the tree, so nothing is refetched.
- The choice is stored in `localStorage` and applied by an inline script before first paint
  (`<html dir="rtl" lang="fa">`), so a Persian visitor never sees the English layout flash.
- Layout uses logical Tailwind utilities (`ms-*`, `pe-*`, `start-*`, `text-end`, `border-s`), so one
  set of classes serves both directions. Directional icons are mirrored with `rtl:-scale-x-100`.
- Interpolated Latin values (amounts, dates, `INV-2026-0042`, `12.5%`) are wrapped in Unicode bidi
  isolates, so the bidi algorithm cannot reorder their parts inside Persian sentences. Chart axes keep
  a left-to-right time axis.
- Vazirmatn (self-hosted, variable) is appended to the font stack, so Latin text keeps Geist and only
  Persian glyphs load the Persian font.

## Consequences
- No runtime dependency and no build step for translations; adding a language is one dictionary.
- Server-rendered text is English in the static HTML and switches on hydration; the inline script
  hides that frame for Persian visitors.
- Business data entered by users (product and customer names) is not translated.
