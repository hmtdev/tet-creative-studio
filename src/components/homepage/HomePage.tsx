import { ArrowRight, Trash2, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import type { AppRoute } from '../../app/routes';
import { STUDIO_IMAGES } from '../../data/assets';
import { TOOL_ORDER } from '../../data/i18n';
import {
  getTemplatesByCategory,
} from '../../data/templates';
import type { ToolCategory } from '../../types';
import { TemplateThumbnail } from '../templates/TemplateThumbnail';
import { Button } from '../ui/button';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

type GalleryFilter = 'trending' | 'avatar-meme' | 'community' | 'featured' | ToolCategory;

const MEME_AVATAR_IDS = new Set([
  'tet-avatar-006',
  'tet-avatar-007',
  'tet-avatar-008',
  'tet-avatar-009',
  'tet-avatar-010',
  'tet-avatar-011',
]);

const TOOL_CARD_STYLE: Record<
  ToolCategory,
  { image?: string; alt: string; surface: string; hoverBorder: string }
> = {
  avatar: {
    alt: 'Tet 2027 cute goat avatar showcase',
    surface: 'bg-[#FFEBE5]',
    hoverBorder: 'hover:border-[#E2797D]',
  },
  'qr-lixi': {
    image: STUDIO_IMAGES.goatLixi,
    alt: 'Cute baby goat peeking behind red Tet lucky money envelopes',
    surface: 'bg-[#FDECE0]',
    hoverBorder: 'hover:border-[#E2797D]',
  },
  'people-counter': {
    image: STUDIO_IMAGES.goatFriends,
    alt: 'Three cute baby goats in festive Tet ao dai outfits',
    surface: 'bg-[#ECF3EA]',
    hoverBorder: 'hover:border-[#7CB096]',
  },
  'greeting-card': {
    image: STUDIO_IMAGES.goatGreeting,
    alt: 'Cute baby goat holding a ribbon-tied Tet greeting card and mai flowers',
    surface: 'bg-[#FEF2D6]',
    hoverBorder: 'hover:border-[#E2B04B]',
  },
  meme: {
    image: STUDIO_IMAGES.goatMeme,
    alt: 'Playful baby goat wearing round sunglasses holding a lucky envelope and banh chung',
    surface: 'bg-[#FDE3CC]',
    hoverBorder: 'hover:border-[#E59866]',
  },
};

function TinyBlossom({ className, petal }: { className?: string; petal: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={className}
      aria-hidden="true"
    >
      <circle cx="18" cy="8.5" r="5.5" fill={petal} />
      <circle cx="27" cy="15" r="5.5" fill={petal} />
      <circle cx="23.5" cy="25.5" r="5.5" fill={petal} />
      <circle cx="12.5" cy="25.5" r="5.5" fill={petal} />
      <circle cx="9" cy="15" r="5.5" fill={petal} />
      <circle cx="18" cy="18" r="3.6" fill="#D95D24" />
    </svg>
  );
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { t, lang } = useI18n();
  const { allTemplates, approvedTemplates } = useCommunity();
  const { projects, removeProject } = useSessionAssets();
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('trending');

  const avatarSamples = useMemo(
    () =>
      getTemplatesByCategory('avatar').filter(
        (tpl) => tpl.id === 'tet-avatar-006' || tpl.id === 'tet-avatar-007',
      ),
    [],
  );

  const displayedTemplates = useMemo(() => {
    if (galleryFilter === 'trending') {
      return allTemplates.filter((tpl) => tpl.trending).slice(0, 6);
    }
    if (galleryFilter === 'avatar-meme') {
      return getTemplatesByCategory('avatar').filter((tpl) => MEME_AVATAR_IDS.has(tpl.id));
    }
    if (galleryFilter === 'community') {
      return approvedTemplates.slice(0, 6);
    }
    if (galleryFilter === 'featured') {
      return allTemplates.filter((tpl) => tpl.featured).slice(0, 4);
    }
    return allTemplates.filter((tpl) => tpl.category === galleryFilter).slice(0, 6);
  }, [allTemplates, approvedTemplates, galleryFilter]);

  const filterOptions: Array<{ id: GalleryFilter; label: string }> = [
    { id: 'trending', label: t.home.tabTrending },
    { id: 'avatar-meme', label: t.home.tabAvatarMeme },
    ...(approvedTemplates.length > 0
      ? [{ id: 'community' as GalleryFilter, label: lang === 'vi' ? 'Cộng đồng' : 'Community' }]
      : []),
    { id: 'featured', label: t.home.tabFeatured },
    ...TOOL_ORDER.map((cat) => ({ id: cat as GalleryFilter, label: t.tools[cat].short })),
  ];

  return (
    <div className="bg-[#FFFBF4] text-[#2B211E]">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[radial-gradient(circle_at_80%_28%,rgba(255,212,190,0.48),transparent_52%),radial-gradient(circle_at_10%_78%,rgba(255,235,179,0.42),transparent_48%)]">
        <TinyBlossom
          petal="#FFD45A"
          className="pointer-events-none absolute -left-2 top-12 hidden h-9 w-9 rotate-12 opacity-75 xl:block"
        />
        <TinyBlossom
          petal="#F9A8B8"
          className="pointer-events-none absolute right-6 top-8 hidden h-8 w-8 -rotate-12 opacity-75 xl:block"
        />

        <div className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:px-8 lg:pb-16 lg:pt-16">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-semibold text-[#C22B30]">
                {t.hero.kicker}
              </p>

              <h1 className="mt-3 font-cute text-[clamp(2.5rem,4.5vw,3.85rem)] font-extrabold leading-[1.08] tracking-tight text-[#2B211E]">
                {t.hero.titlePrefix}
                <span className="relative inline-block text-[#D92D32]">
                  {t.hero.titleAccent}
                  <svg
                    viewBox="0 0 220 14"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-1 left-0 h-3 w-full"
                  >
                    <path
                      d="M4 9.5C52 3 148 2.5 216 9"
                      stroke="#F4B942"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-[#6E5D55] sm:text-lg">
                {t.hero.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => onNavigate({ page: 'editor', tool: 'avatar' })}
                  className="rounded-2xl px-7 shadow-[0_4px_0_#9F1D25] transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_2px_0_#9F1D25]"
                >
                  {t.hero.cta}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => onNavigate({ page: 'templates' })}
                  className="rounded-2xl border-[#EEDAC5] bg-white px-6 text-[#2B211E] hover:border-[#D92D32]/50 hover:bg-[#FFF6EC]"
                >
                  {t.hero.secondaryCta}
                </Button>
                {projects.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'editor',
                        tool: projects[0].category,
                        projectId: projects[0].id,
                      })
                    }
                    className="text-sm font-semibold text-[#9F1D25] underline decoration-[#D92D32]/50 underline-offset-4 transition-colors hover:decoration-[#D92D32] cursor-pointer"
                  >
                    {t.hero.savedPrompt}
                  </button>
                )}
              </div>

              <p className="mt-6 text-xs text-[#7A685F]">{t.hero.note}</p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] overflow-hidden rounded-[28px] border-2 border-[#F1DEC8] bg-[#FFF3E4] shadow-[0_14px_34px_rgba(159,29,37,0.10)] sm:min-h-[390px]">
                <img
                  src={STUDIO_IMAGES.heroGoat}
                  alt="Cute Tet 2027 baby goat mascot crafting lucky money envelopes and greeting cards"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* 4-column factual capability strip below hero split */}
          <div className="mt-12 grid grid-cols-1 divide-y divide-[#EFE0CE] border-y border-[#EFE0CE] sm:grid-cols-2 sm:divide-y-0 lg:mt-16 lg:grid-cols-4 lg:divide-x">
            {t.hero.highlights.map((item) => (
              <div key={item.title} className="px-4 py-4 first:pl-0 last:pr-0 sm:px-5 lg:py-5">
                <p className="font-cute text-base font-bold text-[#2B211E]">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#6E5D55]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Five Creative Tool Cards (Asymmetric Cute Bento) */}
      <section className="relative bg-[#FFF2E6] py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-cute text-3xl font-extrabold tracking-tight text-[#2B211E] sm:text-4xl">
              {t.tools.heading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5D55] sm:text-base">
              {t.tools.subheading}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-6">
            {TOOL_ORDER.map((tool, index) => {
              const info = t.tools[tool];
              const style = TOOL_CARD_STYLE[tool];
              const isWide = index < 2;
              const spanClass = isWide ? 'md:col-span-3' : 'md:col-span-2';
              const count = allTemplates.filter((tpl) => tpl.category === tool).length;

              return (
                <button
                  key={tool}
                  type="button"
                  onClick={() => onNavigate({ page: 'editor', tool })}
                  className={`${spanClass} group flex flex-col overflow-hidden rounded-[26px] border border-[#F0DCC7] bg-white text-left shadow-[0_5px_0_#EED6BE] transition-all duration-200 hover:-translate-y-1 ${style.hoverBorder} cursor-pointer`}
                >
                  {tool === 'avatar' ? (
                    <div
                      className={`relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden ${style.surface}`}
                    >
                      <TinyBlossom
                        petal="#FFD45A"
                        className="pointer-events-none absolute left-6 top-5 h-7 w-7 rotate-12 opacity-85"
                      />
                      <TinyBlossom
                        petal="#F79EB0"
                        className="pointer-events-none absolute bottom-5 right-7 h-6 w-6 -rotate-12 opacity-85"
                      />
                      {avatarSamples[0] && (
                        <div className="-mr-5 h-24 w-24 -rotate-6 overflow-hidden rounded-2xl bg-white p-1 shadow-sm transition-transform duration-200 group-hover:-translate-x-1 group-hover:-rotate-8 sm:h-28 sm:w-28">
                          <TemplateThumbnail template={avatarSamples[0]} className="h-full w-full rounded-xl" />
                        </div>
                      )}
                      <div className="relative z-10 h-32 w-32 overflow-hidden rounded-full bg-[#D92D32] ring-4 ring-white shadow-md transition-transform duration-200 group-hover:scale-105 sm:h-36 sm:w-36">
                        <img
                          src={STUDIO_IMAGES.goatIcon}
                          alt={style.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      {avatarSamples[1] && (
                        <div className="-ml-5 h-24 w-24 rotate-6 overflow-hidden rounded-2xl bg-white p-1 shadow-sm transition-transform duration-200 group-hover:translate-x-1 group-hover:rotate-8 sm:h-28 sm:w-28">
                          <TemplateThumbnail template={avatarSamples[1]} className="h-full w-full rounded-xl" />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`${isWide ? 'aspect-[16/10]' : 'aspect-[4/3]'} w-full overflow-hidden ${style.surface}`}
                    >
                      {style.image && (
                        <img
                          src={style.image}
                          alt={style.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                      )}
                    </div>
                  )}

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <p className="text-xs tabular-nums text-[#7A685F]">
                        {info.size} · {count} {t.home.templateCount}
                      </p>
                      <h3 className="mt-1 font-cute text-xl font-bold tracking-tight text-[#2B211E] transition-colors group-hover:text-[#C22B30]">
                        {info.name}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#6E5D55]">
                        {info.desc}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#D92D32]">
                      {t.tools.open}
                      <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent Local Projects (only shown when user has drafts in IndexedDB) */}
      {projects.length > 0 && (
        <section className="border-t border-[#F0E0CE] bg-[#FFFBF4] py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-cute text-2xl font-extrabold tracking-tight text-[#2B211E] sm:text-3xl">
              {t.footer.saved}
            </h2>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {projects.slice(0, 4).map((proj) => (
                <div
                  key={proj.id}
                  className="group overflow-hidden rounded-[22px] border border-[#F0DCC7] bg-white shadow-[0_4px_0_#F0DFCE]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'editor',
                        tool: proj.category,
                        projectId: proj.id,
                      })
                    }
                    className="flex aspect-square w-full items-center justify-center bg-[#FFF4E8] p-3 cursor-pointer"
                  >
                    {proj.thumbnailDataUrl ? (
                      <img
                        src={proj.thumbnailDataUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full rounded-lg shadow-xs object-contain"
                      />
                    ) : (
                      <span className="text-xs text-[#6E5D55]">{proj.name}</span>
                    )}
                  </button>
                  <div className="flex items-center justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#2B211E]">
                        {proj.name}
                      </p>
                      <p className="text-xs tabular-nums text-[#7A685F]">
                        {t.tools[proj.category].short} · {proj.canvasWidth} × {proj.canvasHeight}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeProject(proj.id)}
                      aria-label="Delete project"
                      className="rounded-lg p-1.5 text-[#6E5D55] transition-colors hover:bg-[#FFF2E6] hover:text-[#D92D32] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Interactive Template Showcase */}
      <section className="border-t border-[#F0E0CE] bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="font-cute text-3xl font-extrabold tracking-tight text-[#2B211E] sm:text-4xl">
                {t.home.trendingTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#6E5D55]">
                {t.home.trendingSub}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                onClick={() => onNavigate({ page: 'ai-request' })}
                className="rounded-2xl border-[#EEDAC5] bg-white text-[#2B211E] hover:border-[#D92D32]/50 hover:bg-[#FFF2E6]"
              >
                <Wand2 className="h-4 w-4 text-[#D92D32]" />
                {lang === 'vi' ? 'Tạo bằng AI' : 'Create with AI'}
              </Button>
              <Button
                variant="outline"
                onClick={() => onNavigate({ page: 'templates' })}
                className="rounded-2xl border-[#EEDAC5] bg-[#FFFBF4] text-[#2B211E] hover:border-[#D92D32]/50 hover:bg-[#FFF2E6]"
              >
                {t.home.viewAll}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Interactive category filter controls */}
          <div
            role="tablist"
            aria-label={t.home.categoriesTitle}
            className="mt-7 flex gap-1.5 overflow-x-auto rounded-2xl bg-[#FFF4E8] p-1.5"
          >
            {filterOptions.map((opt) => {
              const active = galleryFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setGalleryFilter(opt.id)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                    active
                      ? 'bg-[#D92D32] text-white shadow-xs'
                      : 'text-[#6E5D55] hover:bg-white/70 hover:text-[#2B211E]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            className={`mt-8 grid gap-6 ${
              galleryFilter === 'featured'
                ? 'grid-cols-2 lg:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {displayedTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() =>
                  onNavigate({ page: 'editor', tool: tpl.category, templateId: tpl.id })
                }
                className="group flex flex-col overflow-hidden rounded-[24px] border border-[#F0DCC7] bg-[#FFFBF4] text-left shadow-[0_4px_0_#F2E2D0] transition-all duration-200 hover:-translate-y-1 hover:border-[#D92D32]/65 cursor-pointer"
              >
                <div
                  className={`flex w-full items-center justify-center bg-[#FFF2E4] p-4 ${
                    galleryFilter === 'featured' ? 'aspect-[3/4]' : 'aspect-[4/3]'
                  }`}
                >
                  <TemplateThumbnail
                    template={tpl}
                    className="max-h-full max-w-full rounded-lg shadow-sm transition-transform duration-200 group-hover:-rotate-1 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 bg-white p-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[#2B211E] group-hover:text-[#C22B30]">
                      {lang === 'vi' ? tpl.name : tpl.nameEn}
                    </h3>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-[#7A685F]">
                      {t.tools[tpl.category].short} · {tpl.canvasWidth} × {tpl.canvasHeight}
                      {tpl.source === 'community' && tpl.authorName
                        ? ` · ${tpl.authorName}`
                        : tpl.source === 'admin'
                          ? ' · Admin'
                          : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#D92D32]">
                    {t.home.useTemplate}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Popular Categories Quick Strip */}
          <div className="mt-16 border-t border-[#F0E0CE] pt-12">
            <h2 className="font-cute text-2xl font-extrabold tracking-tight text-[#2B211E]">
              {t.home.categoriesTitle}
            </h2>
            <p className="mt-1 text-sm text-[#6E5D55]">{t.home.categoriesSub}</p>
            <div className="mt-6 grid grid-cols-1 divide-y divide-[#F0E0CE] border-y border-[#F0E0CE] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              {TOOL_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onNavigate({ page: 'templates', category: cat })}
                  className="group flex items-center justify-between px-4 py-4 text-left transition-colors hover:bg-[#FFF4E8] sm:flex-col sm:items-start sm:gap-1.5 cursor-pointer"
                >
                  <span className="font-cute text-base font-bold text-[#2B211E] group-hover:text-[#C22B30]">
                    {t.tools[cat].short}
                  </span>
                  <span className="text-xs tabular-nums text-[#7A685F]">
                    {allTemplates.filter((tpl) => tpl.category === cat).length} {t.home.templateCount} · {t.tools[cat].size}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How it works + Cozy Tet 2027 CTA */}
      <section className="bg-[#FFFBF4] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-[#C4242B] px-6 py-12 text-[#FFFBF4] shadow-[0_8px_0_#92191F] sm:px-10 lg:px-14 lg:py-16">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-2xl">
              <h2 className="font-cute text-3xl font-extrabold tracking-tight sm:text-4xl">
                {t.home.howTitle}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#FFFBF4]/85 sm:text-base">
                {t.home.howSub}
              </p>
            </div>
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-[#D92D32] ring-4 ring-[#F6C85F] shadow-md sm:h-28 sm:w-28">
              <img
                src={STUDIO_IMAGES.goatIcon}
                alt="Tet 2027 cute goat mascot"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {t.home.steps.map((step) => (
              <div key={step.num} className="space-y-2 border-t border-[#F6C85F]/40 pt-5">
                <p className="font-cute text-3xl font-extrabold tabular-nums text-[#F6C85F]">
                  {step.num}
                </p>
                <h3 className="text-base font-semibold text-[#FFFBF4]">{step.title}</h3>
                <p className="text-sm leading-relaxed text-[#FFFBF4]/85">{step.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
            <Button
              size="lg"
              variant="gold"
              onClick={() => onNavigate({ page: 'editor', tool: 'avatar' })}
              className="rounded-2xl bg-[#F6C85F] px-7 font-bold text-[#2B211E] shadow-[0_4px_0_#C9962B] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FAD272] active:translate-y-0.5 active:shadow-[0_2px_0_#C9962B]"
            >
              {t.hero.cta}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-xs font-medium text-[#FFFBF4]/80">{t.home.yearWish}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
