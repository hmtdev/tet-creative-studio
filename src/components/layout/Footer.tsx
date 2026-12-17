import { useI18n } from '../../app/providers/I18nProvider';
import type { AppRoute } from '../../app/routes';
import { STUDIO_IMAGES } from '../../data/assets';
import { TOOL_ORDER } from '../../data/i18n';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { t } = useI18n();

  return (
    <footer className="border-t border-[#F0E0CE] bg-[#FFFBF4]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="inline-flex items-center gap-2.5 font-cute text-lg font-extrabold text-[#2B211E]">
              <span className="inline-flex h-8 w-8 shrink-0 overflow-hidden rounded-xl bg-[#D92D32] ring-1 ring-[#E7B84B]/80">
                <img
                  src={STUDIO_IMAGES.goatIcon}
                  alt="Tet 2027 goat icon"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </span>
              {t.brand}
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#6E5D55]">
              {t.footer.desc}
            </p>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h3 className="text-sm font-semibold text-[#252525]">{t.footer.tools}</h3>
            <ul className="space-y-2 text-sm text-[#665E57]">
              {TOOL_ORDER.map((tool) => (
                <li key={tool}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'editor', tool })}
                    className="transition-colors hover:text-[#9F1D25] cursor-pointer"
                  >
                    {t.tools[tool].name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="text-sm font-semibold text-[#252525]">{t.footer.explore}</h3>
            <ul className="space-y-2 text-sm text-[#665E57]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'home' })}
                  className="hover:text-[#9F1D25] cursor-pointer"
                >
                  {t.nav.home}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'templates' })}
                  className="hover:text-[#9F1D25] cursor-pointer"
                >
                  {t.nav.templates}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'about' })}
                  className="hover:text-[#9F1D25] cursor-pointer"
                >
                  {t.nav.about}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#EAE0D2] pt-6 text-xs text-[#665E57]">
          {t.footer.copyright}
        </div>
      </div>
    </footer>
  );
}
