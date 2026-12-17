import { ArrowRight } from 'lucide-react';
import { useI18n } from '../../app/providers/I18nProvider';
import type { AppRoute } from '../../app/routes';
import { Button } from '../ui/button';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  const { t } = useI18n();
  const a = t.about;

  return (
    <div className="min-h-[75vh] bg-[#FFF9F0] py-14 lg:py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
          {a.title}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#665E57] sm:text-lg">
          {a.lead}
        </p>

        <div className="mt-12 space-y-10 border-t border-[#EAE0D2] pt-10">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[#252525]">{a.privacyTitle}</h2>
            <p className="text-sm leading-relaxed text-[#665E57] sm:text-base">
              {a.privacyDesc}
            </p>
          </section>

          <section className="space-y-2 border-t border-[#EAE0D2] pt-8">
            <h2 className="text-lg font-semibold text-[#252525]">{a.bgTitle}</h2>
            <p className="text-sm leading-relaxed text-[#665E57] sm:text-base">
              {a.bgDesc}
            </p>
          </section>

          <section className="space-y-2 border-t border-[#EAE0D2] pt-8">
            <h2 className="text-lg font-semibold text-[#252525]">{a.qrTitle}</h2>
            <p className="text-sm leading-relaxed text-[#665E57] sm:text-base">
              {a.qrDesc}
            </p>
          </section>
        </div>

        <div className="mt-12">
          <Button
            size="lg"
            onClick={() => onNavigate({ page: 'editor', tool: 'avatar' })}
          >
            {a.startCta}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
