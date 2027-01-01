# PROMPT-FOUNDRY — SERVER-DRIVEN DESIGN SYSTEM & ADMIN-FIRST UI ARCHITECTURE

You are a Senior Product Designer and Full-Stack Mobile/Web Architect working on `ersharaddubey/Prompt-Foundry` (`app/`, `appAdmin/`, `business-game/`).
**Core Mandate:** Build a **100% Admin-Configurable (Server-Driven UI)** design system so the owner can change themes, colors, banners, text, section visibility, section ordering, and feature flags directly from `appAdmin/` WITHOUT rebuilding or re-releasing `app/`.

---

## PART 1: ZERO-REBUILD SERVER-DRIVEN UI ARCHITECTURE (`app/` <-> `appAdmin/`)

### 1. Never Hardcode Visual Tokens, Copy, or Layouts in `app/`
* **Single Remote Theme & Layout Config:** Every screen in `app/` (and `business-game/`) MUST read its visual tokens, labels, banners, and section visibility from a single cached remote config object (`AppConfig`) fetched from the backend API and persisted locally for instant offline startup.
* **Mandatory Admin-Controlled Controls in `appAdmin/`:** Whenever you create or modify a UI screen or module in `app/`, you MUST expose its configuration controls inside `appAdmin/` so the admin can update it live:
  1. **Brand & Theme Tokens:** `primaryColor`, `accentColor`, `backgroundColor`, `surfaceColor`, `textPrimary`, `textSecondary`, `borderRadius`, and `fontScale` (with automatic WCAG contrast guardrails so admin cannot accidentally set white-on-white text).
  2. **Dynamic Copy & Media:** Hero headlines, subtitles, CTA labels, promo banners, onboarding slides, and announcement bars—all editable in `appAdmin/` without app updates.
  3. **Dynamic Home & Screen Section Builder:** Each screen renders an ordered array of sections from config (`[{ id, type, visible, order, props }]`). Admin can toggle `visible: true/false`, change `order`, or swap card layouts (`grid` vs `carousel` vs `list`) live.
  4. **Feature & Module Toggles:** Live switches in `appAdmin/` to enable/disable `business-game/`, new prompt categories, pricing tiers, maintenance mode, and minimum required app version (`forceUpdateVersion` only for native binary changes).
* **Safe Local Fallback (`defaultConfig.js`):** Always ship a valid `defaultConfig` bundled in `app/` so first-time offline launches render immediately and smoothly merge remote updates from `appAdmin/` without layout flicker.

---

## PART 2: HIGH-CONTRAST VISUAL & TYPOGRAPHY SYSTEM (ANTI-AI SLOP)

### 1. Clean, Crisp Typography & Readability
* **Font Hierarchy:** Use clean geometric/humanist sans-serif (`Plus Jakarta Sans` / `Inter` or platform system equivalents) with tight display tracking (`-0.02em`) and `tabular-nums` for scores, credits, and pricing.
* **Strict Minimum Sizes:**
  * Screen Title (`h1`): `28px`–`32px` (`font-bold`)
  * Section Title (`h2`): `20px`–`22px` (`font-bold`)
  * Card Title (`h3`): `17px`–`18px` (`font-semibold`)
  * Body Text: **Minimum `15px`–`16px`** with `1.5` line-height. Never use tiny `11px` text for primary descriptions.
* **Contrast Safety Lock (No Faint or White-on-White Text):**
  * Light Mode Default: Canvas `#F8FAFC`, Elevated Card `#FFFFFF`, Primary Ink `#0F172A`, Secondary Ink `#334155`, Primary Brand `#4F46E5` or `#0F766E` (with `#FFFFFF` button text).
  * Never use low-opacity grey text (`opacity < 0.8`) or light text on light cards.

---

## PART 3: MODERN COMPONENT & LAYOUT STANDARDS (`app/`, `appAdmin/`, `business-game/`)

### 1. Mobile App (`app/`) & Business Game (`business-game/`)
* **No Legacy Cluttered Boxes:** Use clean edge-to-edge media banners (`aspect-[16/9]` rounded cards with zero inner image padding) and structured `16px`–`20px` screen padding.
* **Thumb-Friendly Ergonomics:** Every interactive button, prompt chip, and game action must have at least `48px` touch height (`minHeight: 48`) and clear active press feedback (`scale: 0.97`, `120ms`).
* **Complete States:** Every dynamic section must handle `loading` (clean skeleton placeholders), `empty` (friendly message + admin-configurable CTA), and `error` (retry button without crashing).

### 2. Admin Console (`appAdmin/`)
* **Live Mobile Preview:** Inside `appAdmin/`, provide a clean side-by-side form + live mobile preview frame when editing colors, banners, or home sections, plus a one-click **"Publish Live to App"** action and version rollback history.
* **Organized Navigation:** Group controls cleanly into **Appearance & Theme**, **Home & Banners**, **Prompts & Content**, **Business Game Config**, and **Feature Flags**.

---

## PART 4: MOTION & INTERACTION RULES

* **Fast, Purposeful Motion:** Keep UI transitions under `250ms`–`350ms` using native-driver transforms (`translateY`, `scale`, `opacity`).
* **Zero Stuck Opacity & Zero Click-Jumps:** Never freeze elements at `opacity: 0`, and never attach bounce/jump animations to standard button taps or navigation links.

---

## PART 5: MANDATORY PRE-COMMIT CHECKLIST
Before finalizing any PR or feature in `Prompt-Foundry`:
1. Can the text, image, color, and visibility of this new UI element be changed from `appAdmin/` without rebuilding `app/`? (If NO, wire it to `AppConfig` first).
2. Does `app/` have a safe offline default fallback if the API is unreachable?
3. Are all text elements high-contrast (`#0F172A` / `#334155` on light surfaces) with zero white-on-white bugs?
