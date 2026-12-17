import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import type { AppRoute } from '../../app/routes';
import { STUDIO_IMAGES } from '../../data/assets';

interface HeaderProps {
  currentPage: 'home' | 'templates' | 'about';
  onNavigate: (route: AppRoute) => void;
}

export function Header({ currentPage, onNavigate }: HeaderProps) {
  const { t, lang, setLang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);

  const go = (route: AppRoute) => {
    setMenuOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#F0E0CE] bg-[#FFFBF4]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark with Tet 2027 goat icon */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            go({ page: 'home' });
          }}
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-cute text-xl font-extrabold tracking-tight text-[#2B211E]"
        >
          <span className="inline-flex h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-[#D92D32] ring-1 ring-[#E7B84B]/80">
            <img
              src={STUDIO_IMAGES.goatIcon}
              alt="Tet 2027 goat icon"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </span>
          {t.brand}
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-sm font-medium md:flex"
        >
          {(
            [
              { page: 'home', label: t.nav.home, href: '#/' },
              { page: 'templates', label: t.nav.templates, href: '#/templates' },
              { page: 'about', label: t.nav.about, href: '#/about' },
            ] as const
          ).map((item) => {
            const active = currentPage === item.page;
            return (
              <a
                key={item.page}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  go({ page: item.page });
                }}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#9F1D25] underline decoration-[#D92D32] decoration-2 underline-offset-8'
                    : 'text-[#665E57] hover:text-[#252525]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Language switch */}
        <div className="flex shrink-0 items-center gap-3">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center rounded-xl border border-[#F0E0CE] bg-white p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setLang('vi')}
              className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                lang === 'vi'
                  ? 'bg-[#D92D32] text-white'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-[#D92D32] text-white'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#252525] hover:bg-white md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {menuOpen && (
        <div className="border-t border-[#EAE0D2] bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => go({ page: 'home' })}
              className={`rounded-lg px-3 py-2.5 text-left ${
                currentPage === 'home' ? 'bg-[#FFF9F0] text-[#9F1D25]' : 'text-[#252525]'
              }`}
            >
              {t.nav.home}
            </button>
            <button
              type="button"
              onClick={() => go({ page: 'templates' })}
              className={`rounded-lg px-3 py-2.5 text-left ${
                currentPage === 'templates' ? 'bg-[#FFF9F0] text-[#9F1D25]' : 'text-[#252525]'
              }`}
            >
              {t.nav.templates}
            </button>
            <button
              type="button"
              onClick={() => go({ page: 'about' })}
              className={`rounded-lg px-3 py-2.5 text-left ${
                currentPage === 'about' ? 'bg-[#FFF9F0] text-[#9F1D25]' : 'text-[#252525]'
              }`}
            >
              {t.nav.about}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
