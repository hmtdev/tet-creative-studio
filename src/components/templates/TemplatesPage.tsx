import { Search, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import type { AppRoute } from '../../app/routes';
import { TOOL_ORDER } from '../../data/i18n';
import type { ToolCategory } from '../../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { TemplateThumbnail } from './TemplateThumbnail';

interface TemplatesPageProps {
  initialCategory?: ToolCategory;
  onNavigate: (route: AppRoute) => void;
}

export function TemplatesPage({ initialCategory, onNavigate }: TemplatesPageProps) {
  const { t, lang } = useI18n();
  const { allTemplates, approvedTemplates } = useCommunity();
  const [category, setCategory] = useState<'all' | 'community' | ToolCategory>(
    initialCategory ?? 'all'
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    setCategory(initialCategory ?? 'all');
  }, [initialCategory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (category === 'community') {
        if (tpl.source !== 'community' && tpl.source !== 'admin') return false;
      } else if (category !== 'all' && tpl.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.nameEn.toLowerCase().includes(q) ||
        (tpl.authorName ?? '').toLowerCase().includes(q) ||
        tpl.id.toLowerCase().includes(q)
      );
    });
  }, [allTemplates, category, query]);

  return (
    <div className="min-h-[75vh] bg-[#FFF9F0] py-12 lg:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-serif text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
              {t.templatesPage.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#665E57] sm:text-base">
              {t.templatesPage.subtitle}
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => onNavigate({ page: 'ai-request' })}
            className="rounded-xl bg-white"
          >
            <Wand2 className="h-4 w-4 text-[#D92D32]" />
            {lang === 'vi' ? 'Tạo mẫu bằng AI' : 'Generate with AI'}
          </Button>
        </div>

        {/* Filter bar */}
        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F2E9DC] p-1">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                category === 'all'
                  ? 'bg-white text-[#252525] shadow-xs'
                  : 'text-[#665E57] hover:text-[#252525]'
              }`}
            >
              {t.templatesPage.all} ({allTemplates.length})
            </button>
            {approvedTemplates.length > 0 && (
              <button
                type="button"
                onClick={() => setCategory('community')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  category === 'community'
                    ? 'bg-white text-[#252525] shadow-xs'
                    : 'text-[#665E57] hover:text-[#252525]'
                }`}
              >
                {lang === 'vi' ? 'Cộng đồng' : 'Community'} ({approvedTemplates.length})
              </button>
            )}
            {TOOL_ORDER.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-white text-[#252525] shadow-xs'
                    : 'text-[#665E57] hover:text-[#252525]'
                }`}
              >
                {t.tools[cat].short}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#665E57]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.templatesPage.searchPlaceholder}
              className="pl-9"
            />
          </div>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="mt-16 flex flex-col items-center gap-3 rounded-2xl border border-[#EAE0D2] bg-white py-16 text-center">
            <p className="text-sm text-[#665E57]">{t.templatesPage.empty}</p>
            <Button
              variant="outline"
              onClick={() => {
                setCategory('all');
                setQuery('');
              }}
            >
              {t.templatesPage.resetFilter}
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() =>
                  onNavigate({ page: 'editor', tool: tpl.category, templateId: tpl.id })
                }
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE0D2] bg-white text-left transition-colors hover:border-[#D92D32]/70 cursor-pointer"
              >
                <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#F5ECE0] p-4">
                  <TemplateThumbnail
                    template={tpl}
                    className="max-h-full max-w-full rounded shadow-sm transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[#252525] group-hover:text-[#9F1D25]">
                      {lang === 'vi' ? tpl.name : tpl.nameEn}
                    </h2>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-[#665E57]">
                      {t.tools[tpl.category].short}
                      {tpl.source === 'community' && tpl.authorName
                        ? ` · ${tpl.authorName}`
                        : tpl.source === 'admin'
                          ? ' · Admin'
                          : ''}
                      {' · '}
                      {tpl.canvasWidth} × {tpl.canvasHeight}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#D92D32]">
                    {t.home.useTemplate}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
