/**
 * components/Header.tsx
 *
 * Sticky site header containing:
 *   - Monogram (left)
 *   - Nav links with active-section highlighting (centre, hidden on mobile)
 *   - ThemeToggle + StatusBadge (right)
 *   - Hamburger button on mobile that opens/closes a full nav menu
 *
 * Active section is tracked by the useActiveSection hook via
 * IntersectionObserver so it stays correct during scroll without
 * adding a scroll event listener.
 */
import { useState } from 'react';
import { Monogram } from './Monogram';
import { ThemeToggle } from './ThemeToggle';
import { StatusBadge } from './StatusBadge';
import { useActiveSection } from '../hooks/useActiveSection';

/** The six main sections in order. */
const NAV_LINKS = [
  { label: 'Home',       href: '#home' },
  { label: 'About',      href: '#about' },
  { label: 'Skills',     href: '#skills' },
  { label: 'Projects',   href: '#projects' },
  { label: 'Experience', href: '#experience' },
  { label: 'Contact',    href: '#contact' },
] as const;

const SECTION_IDS = NAV_LINKS.map((l) => l.href.slice(1));

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeId = useActiveSection(SECTION_IDS);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header
      className="
        sticky top-0 z-50
        bg-panel border-b border-line
        transition-colors duration-[220ms]
      "
      style={{ backdropFilter: 'blur(8px)' }}
    >
      <div
        className="
          max-w-7xl mx-auto
          flex items-center justify-between
          px-4 sm:px-6 lg:px-10
          h-14
        "
      >
        {/* ── Left: Monogram ─────────────────────────────────────────── */}
        <a
          href="#home"
          className="text-text hover:text-accent transition-colors duration-200 flex-shrink-0"
          aria-label="Go to top"
        >
          <Monogram />
        </a>

        {/* ── Centre: Nav links (desktop) ─────────────────────────────── */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map(({ label, href }) => {
            const id = href.slice(1);
            const isActive = activeId === id;
            return (
              <a
                key={href}
                href={href}
                className={`
                  px-3 py-1.5 rounded text-sm font-medium
                  transition-colors duration-200
                  ${isActive
                    ? 'text-accent'
                    : 'text-mute hover:text-text'
                  }
                `}
                aria-current={isActive ? 'location' : undefined}
              >
                {label}
              </a>
            );
          })}
        </nav>

        {/* ── Right: Controls ─────────────────────────────────────────── */}
        <div className="flex items-center gap-3">
          {/* StatusBadge: visible from sm upward */}
          <div className="hidden sm:flex">
            <StatusBadge />
          </div>

          <ThemeToggle />

          {/* Hamburger button (mobile only) */}
          <button
            className="
              md:hidden
              flex flex-col justify-center items-center
              w-8 h-8 gap-1.5
              text-text hover:text-accent
              transition-colors duration-200
              cursor-pointer
            "
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {/* Three bars → X morphing via transforms */}
            <span
              className={`
                block h-0.5 w-5 bg-current rounded
                transition-transform duration-200 origin-center
                ${menuOpen ? 'translate-y-2 rotate-45' : ''}
              `}
            />
            <span
              className={`
                block h-0.5 w-5 bg-current rounded
                transition-opacity duration-200
                ${menuOpen ? 'opacity-0' : ''}
              `}
            />
            <span
              className={`
                block h-0.5 w-5 bg-current rounded
                transition-transform duration-200 origin-center
                ${menuOpen ? '-translate-y-2 -rotate-45' : ''}
              `}
            />
          </button>
        </div>
      </div>

      {/* ── Mobile nav dropdown ────────────────────────────────────────── */}
      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="
            md:hidden
            border-t border-line
            bg-panel
            px-4 py-3
            flex flex-col gap-1
          "
        >
          {/* StatusBadge shown here on tiny screens */}
          <div className="sm:hidden pb-2 border-b border-line mb-1">
            <StatusBadge />
          </div>

          {NAV_LINKS.map(({ label, href }) => {
            const id = href.slice(1);
            const isActive = activeId === id;
            return (
              <a
                key={href}
                href={href}
                onClick={closeMenu}
                className={`
                  px-3 py-2 rounded text-sm font-medium
                  transition-colors duration-200
                  ${isActive
                    ? 'text-accent bg-accent/5'
                    : 'text-mute hover:text-text hover:bg-line'
                  }
                `}
                aria-current={isActive ? 'location' : undefined}
              >
                {label}
              </a>
            );
          })}
        </nav>
      )}
    </header>
  );
}

