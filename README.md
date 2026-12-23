# Pit Wall — Developer Portfolio

> Step 1: Foundation — layout shell, theme system, blueprint grid.

A futuristic, premium developer portfolio themed as a race engineer's control room. Built with React + Vite + TypeScript + Tailwind CSS v4.

---

## Stack

| Layer | Choice |
|---|---|
| Framework | React 19 |
| Bundler | Vite 6 |
| Language | TypeScript 5 (strict) |
| Styling | Tailwind CSS v4 (Vite plugin) |
| Fonts | `@fontsource/space-grotesk`, `@fontsource/jetbrains-mono` (no CDN) |
| Linter | Oxlint |

---

## Getting Started

### Prerequisites

- Node.js ≥ 18 (developed on v24)
- npm ≥ 9

### Install

```bash
npm install
```

### Run (development)

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Build (production)

```bash
npm run build
```

Output is in `dist/`.

### Preview production build

```bash
npm run preview
```

---

## Project Structure

```
src/
├── components/
│   ├── Header.tsx          # Sticky nav, hamburger menu, active section highlight
│   ├── Monogram.tsx        # SVG "T" monogram
│   ├── SectionShell.tsx    # Reusable full-height section wrapper
│   ├── StatusBadge.tsx     # "open to work" pulsing dot label
│   └── ThemeToggle.tsx     # Accessible Night Race / Day Race toggle
├── hooks/
│   ├── useActiveSection.ts # IntersectionObserver nav highlight
│   └── useScrollProgress.ts# 0–1 scroll progress (ready for later steps)
├── lib/
│   ├── theme.ts            # Theme helpers (read/write localStorage, applyTheme)
│   └── ThemeContext.tsx    # React context + provider
├── styles/
│   └── global.css          # Tokens, Tailwind setup, blueprint grid, base styles
├── App.tsx
├── main.tsx
└── vite-env.d.ts
```

---

## Themes

| Token | Night Race (dark) | Day Race (light) |
|---|---|---|
| `--bg` | `#0A0D12` | `#F2EFE6` |
| `--panel` | `#11161D` | `#E9E5D9` |
| `--line` | `rgba(230,234,240,0.14)` | `rgba(30,70,140,0.22)` |
| `--text` | `#E6EAF0` | `#14181F` |
| `--mute` | `#8A94A3` | `#4F5866` |
| `--accent` | `#FFB020` | `#B45F06` |

Theme defaults to the visitor's system preference (`prefers-color-scheme`), is remembered in `localStorage`, and is applied by an inline script in `index.html` before first paint — no flash of wrong theme.

Tailwind classes `bg-bg`, `text-text`, `text-mute`, `text-accent`, `border-line`, `bg-panel` etc. map directly to these tokens.

---

## Accessibility

- All interactive elements are keyboard operable with visible focus rings.
- `aria-pressed` on the theme toggle, `aria-current="location"` on active nav links, `aria-expanded` on the hamburger button.
- `prefers-reduced-motion`: smooth scroll is disabled and all CSS transitions/animations are stripped.

---

## Assumptions

1. The developer's initial ("T") is used as the monogram; replace the SVG text in `Monogram.tsx` with your own.
2. The "open to work" badge text is static — connect to real data in a later step.
3. Oxlint was chosen as the linter (Vite's scaffold default) since the spec did not name a specific one.
4. No `.gitignore` or CI config yet — add as needed.

