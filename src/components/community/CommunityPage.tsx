import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Eye,
  Loader2,
  Palette,
  RefreshCw,
  Search,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import type { AppRoute } from '../../app/routes';
import {
  lookupStickerCode,
  type ModerationStatus,
  type PublicStickerRecord,
} from '../../core/firebase/communityService';
import { formatFirestoreError } from '../../core/firebase/errorMessages';
import { isValidStickerCode, normalizeStickerCode } from '../../core/firebase/sanitize';
import { formatShortAnonymousId } from '../../core/storage/anonymousId';
import { TOOL_ORDER } from '../../data/i18n';
import type { TetTemplate, ToolCategory } from '../../types';
import { StickerStudioModal } from '../sticker/StickerStudioModal';
import { TemplateThumbnail } from '../templates/TemplateThumbnail';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { PublishStickerModal, type StickerDraftForPublish } from './PublishStickerModal';

interface CommunityPageProps {
  onNavigate: (route: AppRoute) => void;
}

type CommunitySubTab = 'all' | 'templates' | 'stickers' | 'mine';

type CodeLookupResult =
  | { kind: 'idle' }
  | { kind: 'loading'; code: string }
  | { kind: 'invalid' }
  | { kind: 'not-found'; code: string }
  | { kind: 'approved'; code: string; record: PublicStickerRecord }
  | { kind: 'status'; code: string; status: ModerationStatus }
  | { kind: 'error'; message: string };

const ALL_VIEW_TEMPLATE_LIMIT = 6;
const ALL_VIEW_STICKER_LIMIT = 10;

function formatShortDate(ms: number, vi: boolean): string {
  if (!ms || !Number.isFinite(ms)) return '';
  try {
    return new Date(ms).toLocaleDateString(vi ? 'vi-VN' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function getStatusMeta(status: ModerationStatus, vi: boolean): { label: string; className: string } {
  if (status === 'approved') {
    return { label: vi ? 'Đã duyệt' : 'Approved', className: 'text-emerald-700' };
  }
  if (status === 'rejected') {
    return { label: vi ? 'Từ chối' : 'Rejected', className: 'text-[#D92D32]' };
  }
  return { label: vi ? 'Chờ duyệt' : 'Pending review', className: 'text-amber-700' };
}

export function CommunityPage({ onNavigate }: CommunityPageProps) {
  const { t, lang } = useI18n();
  const vi = lang === 'vi';
  const { notify } = useToast();
  const {
    approvedTemplates,
    approvedStickers,
    loadingCommunity,
    refreshCommunity,
    fetchStickerByCode,
  } = useCommunity();
  const { anonymousId, deviceProfile } = useSessionAssets();

  const [subTab, setSubTab] = useState<CommunitySubTab>('all');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ToolCategory>('all');
  const [refreshing, setRefreshing] = useState(false);

  const [lookupInput, setLookupInput] = useState('');
  const [lookupState, setLookupState] = useState<CodeLookupResult>({ kind: 'idle' });

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveStickerStatuses, setLiveStickerStatuses] = useState<Record<string, ModerationStatus>>(
    {}
  );
  const [checkingCode, setCheckingCode] = useState<string | null>(null);

  const [previewTemplate, setPreviewTemplate] = useState<TetTemplate | null>(null);
  const [previewSticker, setPreviewSticker] = useState<PublicStickerRecord | null>(null);

  const [studioOpen, setStudioOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishDraft, setPublishDraft] = useState<StickerDraftForPublish | null>(null);

  const approvedStickerByCode = useMemo(() => {
    const map = new Map<string, PublicStickerRecord>();
    for (const stk of approvedStickers) {
      map.set(stk.code, stk);
    }
    return map;
  }, [approvedStickers]);

  const approvedTemplateById = useMemo(() => {
    const map = new Map<string, TetTemplate>();
    for (const tpl of approvedTemplates) {
      map.set(tpl.id, tpl);
    }
    return map;
  }, [approvedTemplates]);

  const myStickers = deviceProfile.submittedStickers;
  const myTemplates = deviceProfile.submittedTemplates;
  const myTotal = myStickers.length + myTemplates.length;
  const recentCodes = useMemo(() => myStickers.slice(0, 4), [myStickers]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredTemplates = useMemo(() => {
    return approvedTemplates.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!normalizedQuery) return true;
      return (
        tpl.name.toLowerCase().includes(normalizedQuery) ||
        tpl.nameEn.toLowerCase().includes(normalizedQuery) ||
        (tpl.authorName ?? '').toLowerCase().includes(normalizedQuery) ||
        tpl.id.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [approvedTemplates, category, normalizedQuery]);

  const filteredStickers = useMemo(() => {
    if (!normalizedQuery) return approvedStickers;
    return approvedStickers.filter(
      (stk) =>
        stk.name.toLowerCase().includes(normalizedQuery) ||
        stk.code.toLowerCase().includes(normalizedQuery) ||
        stk.authorName.toLowerCase().includes(normalizedQuery)
    );
  }, [approvedStickers, normalizedQuery]);

  const visibleTemplates =
    subTab === 'all' ? filteredTemplates.slice(0, ALL_VIEW_TEMPLATE_LIMIT) : filteredTemplates;
  const visibleStickers =
    subTab === 'all' ? filteredStickers.slice(0, ALL_VIEW_STICKER_LIMIT) : filteredStickers;

  const hasActiveFilter = Boolean(normalizedQuery || category !== 'all');

  const handleCopy = useCallback(
    async (value: string, key: string, label?: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        notify(
          label ?? (vi ? `Đã sao chép "${value}"` : `Copied "${value}"`),
          'success'
        );
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1600);
      } catch {
        notify(
          vi ? 'Trình duyệt không cho phép sao chép tự động.' : 'Clipboard access is unavailable.',
          'error'
        );
      }
    },
    [notify, vi]
  );

  const handleDownloadSticker = useCallback(
    (sticker: PublicStickerRecord) => {
      if (!sticker.imageDataUrl.startsWith('data:image/')) {
        notify(vi ? 'Không thể tải ảnh sticker này.' : 'Unable to download this sticker.', 'error');
        return;
      }
      const safeName = sticker.code.replace(/[^a-z0-9-_]/gi, '') || 'tet-sticker';
      const link = document.createElement('a');
      link.href = sticker.imageDataUrl;
      link.download = `${safeName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },
    [notify, vi]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshCommunity();
    } finally {
      setRefreshing(false);
    }
  }, [refreshCommunity]);

  const runCodeLookup = useCallback(
    async (raw: string) => {
      const code = normalizeStickerCode(raw);
      setLookupInput(code || raw.trim());
      if (!isValidStickerCode(code)) {
        setLookupState({ kind: 'invalid' });
        return;
      }

      const cached = approvedStickerByCode.get(code);
      if (cached) {
        setLookupState({ kind: 'approved', code, record: cached });
        setLiveStickerStatuses((prev) => ({ ...prev, [code]: 'approved' }));
        return;
      }

      setLookupState({ kind: 'loading', code });
      try {
        const res = await lookupStickerCode(code);
        if (!res.valid) {
          setLookupState({ kind: 'invalid' });
          return;
        }
        if (!res.exists) {
          setLookupState({ kind: 'not-found', code: res.code });
          return;
        }
        const status: ModerationStatus = res.status ?? 'pending';
        setLiveStickerStatuses((prev) => ({ ...prev, [res.code]: status }));
        if (status === 'approved') {
          const record = await fetchStickerByCode(res.code);
          if (record) {
            setLookupState({ kind: 'approved', code: res.code, record });
            return;
          }
        }
        setLookupState({ kind: 'status', code: res.code, status });
      } catch (err) {
        setLookupState({
          kind: 'error',
          message: formatFirestoreError(
            err,
            vi ? 'Không thể tra cứu mã lúc này.' : 'Could not look up this code right now.',
            vi
          ),
        });
      }
    },
    [approvedStickerByCode, fetchStickerByCode, vi]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runCodeLookup(lookupInput);
  };

  const handleCheckMySticker = async (code: string) => {
    setCheckingCode(code);
    try {
      const res = await lookupStickerCode(code);
      if (res.exists && res.status) {
        setLiveStickerStatuses((prev) => ({ ...prev, [code]: res.status! }));
        const meta = getStatusMeta(res.status, vi);
        notify(
          vi ? `Mã "${code}": ${meta.label}` : `Code "${code}": ${meta.label}`,
          res.status === 'approved' ? 'success' : 'info'
        );
        if (res.status === 'approved' && !approvedStickerByCode.has(code)) {
          void refreshCommunity();
        }
      } else {
        notify(
          vi ? `Không tìm thấy mã "${code}" trên hệ thống.` : `Code "${code}" was not found.`,
          'info'
        );
      }
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể kiểm tra trạng thái lúc này.' : 'Could not check status right now.',
          vi
        ),
        'error'
      );
    } finally {
      setCheckingCode(null);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
  };

  const isInitialLoading =
    loadingCommunity && approvedTemplates.length === 0 && approvedStickers.length === 0;

  return (
    <div className="min-h-[78vh] bg-[#FFFBF4] py-10 text-[#2B211E] lg:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C22B30]">
              <Users className="h-3.5 w-3.5" />
              {vi ? 'Tết Đinh Mùi 2027 · Chia sẻ & Khám phá' : 'Tet 2027 · Share & Discover'}
            </p>
            <h1 className="mt-1.5 font-cute text-3xl font-extrabold tracking-tight text-[#2B211E] sm:text-4xl">
              Community
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5D55] sm:text-base">
              {vi
                ? 'Kho template và sticker do cộng đồng chia sẻ và đã được Admin kiểm duyệt. Mở dùng ngay trong trình sửa hoặc gửi sticker mang mã riêng của bạn.'
                : 'Templates and stickers shared by creators and reviewed by Admin. Open any template in the editor or share your own sticker with a unique code.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setStudioOpen(true)} className="rounded-xl">
              <Upload className="h-4 w-4" />
              {vi ? 'Chia sẻ sticker' : 'Share sticker'}
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate({ page: 'ai-request' })}
              className="rounded-xl bg-white"
            >
              <Wand2 className="h-4 w-4 text-[#D92D32]" />
              {vi ? 'Tạo bằng AI' : 'AI Studio'}
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => void handleRefresh()}
              disabled={refreshing || loadingCommunity}
              aria-label={vi ? 'Làm mới danh sách cộng đồng' : 'Refresh community library'}
              className="rounded-xl bg-white"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#6E5D55] ${
                  refreshing || loadingCommunity ? 'animate-spin' : ''
                }`}
              />
            </Button>
          </div>
        </div>

        {/* Slim hairline summary strip */}
        <div className="mt-7 grid grid-cols-1 divide-y divide-[#F0DCC7] overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            onClick={() => setSubTab('templates')}
            className={`flex items-baseline justify-between gap-3 px-5 py-4 text-left transition-colors cursor-pointer ${
              subTab === 'templates' ? 'bg-[#FFF5E8]' : 'hover:bg-[#FFFBF4]'
            }`}
          >
            <div>
              <p className="text-xs font-medium text-[#6E5D55]">
                {vi ? 'Template cộng đồng' : 'Community templates'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8E7B71]">
                {vi ? 'Đã duyệt · Mở chỉnh sửa từng lớp' : 'Approved · Editable layers'}
              </p>
            </div>
            <span className="font-cute text-2xl font-extrabold tabular-nums text-[#2B211E]">
              {approvedTemplates.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('stickers')}
            className={`flex items-baseline justify-between gap-3 px-5 py-4 text-left transition-colors cursor-pointer ${
              subTab === 'stickers' ? 'bg-[#FFF5E8]' : 'hover:bg-[#FFFBF4]'
            }`}
          >
            <div>
              <p className="text-xs font-medium text-[#6E5D55]">
                {vi ? 'Sticker cộng đồng' : 'Community stickers'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8E7B71]">
                {vi ? 'Tra bằng mã riêng · Tải PNG' : 'Search by code · PNG download'}
              </p>
            </div>
            <span className="font-cute text-2xl font-extrabold tabular-nums text-[#2B211E]">
              {approvedStickers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('mine')}
            className={`flex items-baseline justify-between gap-3 px-5 py-4 text-left transition-colors cursor-pointer ${
              subTab === 'mine' ? 'bg-[#FFF5E8]' : 'hover:bg-[#FFFBF4]'
            }`}
          >
            <div>
              <p className="text-xs font-medium text-[#6E5D55]">
                {vi ? 'Đã gửi từ máy này' : 'Sent from this device'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#8E7B71]">
                {formatShortAnonymousId(anonymousId)}
              </p>
            </div>
            <span className="font-cute text-2xl font-extrabold tabular-nums text-[#9F1D25]">
              {myTotal}
            </span>
          </button>
        </div>

        {/* Sub-tabs & search */}
        <div className="mt-7 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#F0DCC7] bg-white p-1">
            {(
              [
                { id: 'all', label: vi ? 'Tất cả' : 'All' },
                {
                  id: 'templates',
                  label: `${vi ? 'Template' : 'Templates'} (${approvedTemplates.length})`,
                },
                {
                  id: 'stickers',
                  label: `${vi ? 'Sticker' : 'Stickers'} (${approvedStickers.length})`,
                },
                {
                  id: 'mine',
                  label: `${vi ? 'Của máy này' : 'My device'} (${myTotal})`,
                },
              ] as const
            ).map((item) => {
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer sm:text-sm ${
                    active
                      ? 'bg-[#D92D32] text-white'
                      : 'text-[#6E5D55] hover:bg-[#FFF5E8] hover:text-[#2B211E]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {subTab !== 'mine' && (
            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A685F]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  vi ? 'Tìm tên mẫu, sticker, mã, tác giả...' : 'Search name, code, creator...'
                }
                className="bg-white pl-9 pr-8"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={vi ? 'Xóa từ khóa' : 'Clear search'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#7A685F] hover:text-[#2B211E] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Category filter for templates */}
        {(subTab === 'all' || subTab === 'templates') && approvedTemplates.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[#EAE0D2] pb-2.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`whitespace-nowrap pb-1 transition-colors cursor-pointer ${
                category === 'all'
                  ? 'border-b-2 border-[#D92D32] font-semibold text-[#9F1D25]'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              {vi ? 'Tất cả danh mục' : 'All categories'}
            </button>
            {TOOL_ORDER.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`whitespace-nowrap pb-1 transition-colors cursor-pointer ${
                  category === cat
                    ? 'border-b-2 border-[#D92D32] font-semibold text-[#9F1D25]'
                    : 'text-[#6E5D55] hover:text-[#2B211E]'
                }`}
              >
                {t.tools[cat].short}
              </button>
            ))}
          </div>
        )}

        {/* Exact sticker code lookup bar */}
        {(subTab === 'all' || subTab === 'stickers') && (
          <div className="mt-5 rounded-2xl border border-[#F0DCC7] bg-white px-4 py-3.5">
            <form
              onSubmit={handleLookupSubmit}
              className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
            >
              <label
                htmlFor="community-code-lookup"
                className="shrink-0 text-xs font-semibold text-[#2B211E]"
              >
                {vi ? 'Tra cứu mã sticker' : 'Sticker code lookup'}
              </label>
              <div className="flex flex-1 items-center gap-2">
                <Input
                  id="community-code-lookup"
                  value={lookupInput}
                  onChange={(e) => {
                    setLookupInput(e.target.value);
                    if (lookupState.kind !== 'idle') setLookupState({ kind: 'idle' });
                  }}
                  placeholder={vi ? 'Nhập mã (vd: name-1111)' : 'Enter code (e.g. name-1111)'}
                  className="max-w-xs font-mono text-sm"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={!lookupInput.trim() || lookupState.kind === 'loading'}
                >
                  {lookupState.kind === 'loading' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  {vi ? 'Tra mã' : 'Look up'}
                </Button>
                {lookupState.kind !== 'idle' && (
                  <button
                    type="button"
                    onClick={() => {
                      setLookupInput('');
                      setLookupState({ kind: 'idle' });
                    }}
                    className="text-xs font-medium text-[#6E5D55] hover:text-[#2B211E] cursor-pointer"
                  >
                    {vi ? 'Đóng' : 'Clear'}
                  </button>
                )}
              </div>

              {recentCodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7A685F]">
                  <span>{vi ? 'Gần đây:' : 'Recent:'}</span>
                  {recentCodes.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => void runCodeLookup(item.code)}
                      className="font-mono font-medium text-[#9F1D25] hover:underline cursor-pointer"
                    >
                      {item.code}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {lookupState.kind === 'invalid' && (
              <p className="mt-2.5 text-xs font-medium text-[#D92D32]">
                {vi
                  ? 'Mã sticker cần dùng chữ thường không dấu, số và dấu gạch ngang (ví dụ: name-1111, dài 4–40 ký tự).'
                  : 'Code must use lowercase letters, numbers, and a hyphen (e.g. name-1111, 4–40 chars).'}
              </p>
            )}
            {lookupState.kind === 'not-found' && (
              <p className="mt-2.5 text-xs text-[#6E5D55]">
                {vi
                  ? `Không tìm thấy sticker nào có mã "${lookupState.code}".`
                  : `No sticker found for code "${lookupState.code}".`}
              </p>
            )}
            {lookupState.kind === 'status' && (
              <p
                className={`mt-2.5 text-xs font-medium ${
                  getStatusMeta(lookupState.status, vi).className
                }`}
              >
                {lookupState.status === 'pending'
                  ? vi
                    ? `Mã "${lookupState.code}" đang chờ Admin kiểm duyệt và chưa hiển thị công khai.`
                    : `Code "${lookupState.code}" is awaiting Admin review and is not public yet.`
                  : vi
                    ? `Mã "${lookupState.code}" đã bị từ chối khi kiểm duyệt.`
                    : `Code "${lookupState.code}" was rejected during review.`}
              </p>
            )}
            {lookupState.kind === 'error' && (
              <p className="mt-2.5 text-xs font-medium text-[#D92D32]">{lookupState.message}</p>
            )}
            {lookupState.kind === 'approved' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0DCC7] pt-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPreviewSticker(lookupState.record)}
                    className="checkerboard-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#EAE0D2] p-1 cursor-pointer"
                  >
                    <img
                      src={lookupState.record.imageDataUrl}
                      alt={lookupState.record.name}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#2B211E]">
                      {lookupState.record.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#6E5D55]">
                      <span className="font-mono font-medium text-[#9F1D25]">
                        {lookupState.record.code}
                      </span>
                      {' · '}
                      {lookupState.record.authorName}
                      {' · '}
                      <span className="font-medium text-emerald-700">
                        {vi ? 'Đã duyệt' : 'Approved'}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewSticker(lookupState.record)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {vi ? 'Xem' : 'Preview'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void handleCopy(lookupState.record.code, `lookup-${lookupState.record.code}`)
                    }
                  >
                    {copiedKey === `lookup-${lookupState.record.code}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {vi ? 'Chép mã' : 'Copy'}
                  </Button>
                  <Button size="sm" onClick={() => handleDownloadSticker(lookupState.record)}>
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main body */}
        {isInitialLoading ? (
          <div className="mt-16 flex flex-col items-center justify-center gap-3 text-sm text-[#6E5D55]">
            <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
            <span>{vi ? 'Đang tải kho cộng đồng...' : 'Loading community library...'}</span>
          </div>
        ) : subTab === 'mine' ? (
          <div className="mt-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F0DCC7] bg-white px-5 py-4 text-xs text-[#6E5D55]">
              <p className="leading-relaxed">
                {vi
                  ? 'Danh sách này được lưu cục bộ theo mã thiết bị ẩn danh của trình duyệt — không cần đăng nhập.'
                  : 'This history is stored locally under your anonymous browser device ID — no account needed.'}
              </p>
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    anonymousId,
                    'device-id',
                    vi ? 'Đã sao chép mã thiết bị' : 'Copied device ID'
                  )
                }
                className="inline-flex items-center gap-1.5 font-mono font-medium text-[#2B211E] hover:text-[#9F1D25] cursor-pointer"
              >
                <span>{formatShortAnonymousId(anonymousId)}</span>
                {copiedKey === 'device-id' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5 opacity-70" />
                )}
              </button>
            </div>

            {myTotal === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#EAE0D2] bg-white px-6 py-16 text-center">
                <p className="font-cute text-lg font-bold text-[#2B211E]">
                  {vi ? 'Bạn chưa gửi mẫu hay sticker nào từ máy này' : 'No submissions from this device yet'}
                </p>
                <p className="max-w-md text-sm text-[#6E5D55]">
                  {vi
                    ? 'Tạo sticker tách nền hoặc thiết kế template rồi gửi lên Community để mọi người cùng dùng sau khi Admin duyệt.'
                    : 'Cut out a sticker or design a template, then submit it to Community for Admin review.'}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button onClick={() => setStudioOpen(true)}>
                    <Upload className="h-4 w-4" />
                    {vi ? 'Chia sẻ sticker' : 'Share sticker'}
                  </Button>
                  <Button variant="outline" onClick={() => onNavigate({ page: 'ai-request' })}>
                    <Wand2 className="h-4 w-4 text-[#D92D32]" />
                    {vi ? 'Tạo bằng AI' : 'AI Studio'}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => onNavigate({ page: 'editor', tool: 'avatar' })}
                  >
                    <Palette className="h-4 w-4" />
                    {vi ? 'Mở trình sửa' : 'Open editor'}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {myStickers.length > 0 && (
                  <section>
                    <h2 className="font-cute text-xl font-bold text-[#2B211E]">
                      {vi ? 'Sticker đã gửi' : 'Submitted stickers'} ({myStickers.length})
                    </h2>
                    <div className="mt-3 divide-y divide-[#F0DCC7] overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white">
                      {myStickers.map((item) => {
                        const approvedRec = approvedStickerByCode.get(item.code);
                        const status: ModerationStatus = approvedRec
                          ? 'approved'
                          : liveStickerStatuses[item.code] ?? item.status;
                        const meta = getStatusMeta(status, vi);
                        return (
                          <div
                            key={item.code}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {approvedRec ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewSticker(approvedRec)}
                                  className="checkerboard-bg flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#EAE0D2] p-1 cursor-pointer"
                                >
                                  <img
                                    src={approvedRec.imageDataUrl}
                                    alt={item.name}
                                    referrerPolicy="no-referrer"
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </button>
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] font-mono text-[10px] font-semibold text-[#7A685F]">
                                  PNG
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#2B211E]">
                                  {item.name}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-[#6E5D55]">
                                  <span className="font-mono text-[#9F1D25]">{item.code}</span>
                                  {' · '}
                                  <span className={`font-medium ${meta.className}`}>
                                    {meta.label}
                                  </span>
                                  {item.submittedAt
                                    ? ` · ${formatShortDate(item.submittedAt, vi)}`
                                    : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {approvedRec ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setPreviewSticker(approvedRec)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  {vi ? 'Xem' : 'Preview'}
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={checkingCode === item.code}
                                  onClick={() => void handleCheckMySticker(item.code)}
                                >
                                  {checkingCode === item.code ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-3.5 w-3.5" />
                                  )}
                                  {vi ? 'Kiểm tra' : 'Check'}
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleCopy(item.code, `my-${item.code}`)}
                              >
                                {copiedKey === `my-${item.code}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {vi ? 'Chép mã' : 'Copy'}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {myTemplates.length > 0 && (
                  <section>
                    <h2 className="font-cute text-xl font-bold text-[#2B211E]">
                      {vi ? 'Template đã gửi' : 'Submitted templates'} ({myTemplates.length})
                    </h2>
                    <div className="mt-3 divide-y divide-[#F0DCC7] overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white">
                      {myTemplates.map((item) => {
                        const approvedTpl = approvedTemplateById.get(item.id);
                        const status: ModerationStatus = approvedTpl ? 'approved' : item.status;
                        const meta = getStatusMeta(status, vi);
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#2B211E]">
                                {item.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-[#6E5D55]">
                                <span className={`font-medium ${meta.className}`}>
                                  {meta.label}
                                </span>
                                {item.submittedAt
                                  ? ` · ${formatShortDate(item.submittedAt, vi)}`
                                  : ''}
                              </p>
                            </div>

                            {approvedTpl && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onNavigate({
                                    page: 'editor',
                                    tool: approvedTpl.category,
                                    templateId: approvedTpl.id,
                                  })
                                }
                              >
                                {t.home.useTemplate}
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="mt-8 space-y-12">
            {/* Templates section */}
            {(subTab === 'all' || subTab === 'templates') && (
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-cute text-xl font-bold text-[#2B211E] sm:text-2xl">
                    {vi ? 'Template cộng đồng' : 'Community templates'}{' '}
                    <span className="text-base font-semibold text-[#8E7B71]">
                      ({filteredTemplates.length})
                    </span>
                  </h2>
                  {subTab === 'all' && filteredTemplates.length > ALL_VIEW_TEMPLATE_LIMIT && (
                    <button
                      type="button"
                      onClick={() => setSubTab('templates')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                    >
                      {vi ? 'Xem tất cả' : 'View all'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {visibleTemplates.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-[#EAE0D2] bg-white px-6 py-12 text-center">
                    <p className="text-sm text-[#6E5D55]">
                      {hasActiveFilter
                        ? vi
                          ? 'Không có template cộng đồng nào khớp bộ lọc hiện tại.'
                          : 'No community templates match your current filter.'
                        : vi
                          ? 'Chưa có template cộng đồng nào được duyệt. Hãy là người đầu tiên chia sẻ từ trình sửa!'
                          : 'No approved community templates yet. Be the first to share one from the editor!'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {hasActiveFilter ? (
                        <Button variant="outline" size="sm" onClick={resetFilters}>
                          {t.templatesPage.resetFilter}
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            onClick={() => onNavigate({ page: 'editor', tool: 'avatar' })}
                          >
                            <Palette className="h-3.5 w-3.5" />
                            {vi ? 'Mở trình sửa' : 'Open editor'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onNavigate({ page: 'ai-request' })}
                          >
                            <Wand2 className="h-3.5 w-3.5 text-[#D92D32]" />
                            {vi ? 'Tạo bằng AI' : 'AI Studio'}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleTemplates.map((tpl) => (
                      <article
                        key={tpl.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE0D2] bg-white transition-colors hover:border-[#D92D32]/60"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="flex aspect-[4/3] w-full items-center justify-center bg-[#F5ECE0] p-4 cursor-pointer"
                          aria-label={`${vi ? 'Xem trước' : 'Preview'} ${
                            vi ? tpl.name : tpl.nameEn
                          }`}
                        >
                          <TemplateThumbnail
                            template={tpl}
                            className="max-h-full max-w-full rounded shadow-sm transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        </button>
                        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-[#252525]">
                              {vi ? tpl.name : tpl.nameEn}
                            </h3>
                            <p className="mt-0.5 truncate text-xs tabular-nums text-[#665E57]">
                              {t.tools[tpl.category].short}
                              {' · '}
                              {tpl.source === 'admin' ? 'Admin' : tpl.authorName || (vi ? 'Ẩn danh' : 'Anonymous')}
                              {' · '}
                              {tpl.canvasWidth}×{tpl.canvasHeight}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-[#F4EAE0] pt-3">
                            <button
                              type="button"
                              onClick={() => setPreviewTemplate(tpl)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#665E57] hover:text-[#252525] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {vi ? 'Xem nhanh' : 'Preview'}
                            </button>
                            <Button
                              size="sm"
                              onClick={() =>
                                onNavigate({
                                  page: 'editor',
                                  tool: tpl.category,
                                  templateId: tpl.id,
                                })
                              }
                            >
                              {t.home.useTemplate}
                            </Button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Stickers section */}
            {(subTab === 'all' || subTab === 'stickers') && (
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-cute text-xl font-bold text-[#2B211E] sm:text-2xl">
                    {vi ? 'Sticker cộng đồng' : 'Community stickers'}{' '}
                    <span className="text-base font-semibold text-[#8E7B71]">
                      ({filteredStickers.length})
                    </span>
                  </h2>
                  {subTab === 'all' && filteredStickers.length > ALL_VIEW_STICKER_LIMIT && (
                    <button
                      type="button"
                      onClick={() => setSubTab('stickers')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                    >
                      {vi ? 'Xem tất cả' : 'View all'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {visibleStickers.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-[#EAE0D2] bg-white px-6 py-12 text-center">
                    <p className="text-sm text-[#6E5D55]">
                      {normalizedQuery
                        ? vi
                          ? 'Không có sticker cộng đồng nào khớp từ khóa tìm kiếm.'
                          : 'No community stickers match your search.'
                        : vi
                          ? 'Chưa có sticker cộng đồng nào được duyệt. Tải ảnh lên tách nền và chia sẻ sticker đầu tiên!'
                          : 'No approved community stickers yet. Cut out an image and share the first one!'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {normalizedQuery ? (
                        <Button variant="outline" size="sm" onClick={() => setQuery('')}>
                          {t.templatesPage.resetFilter}
                        </Button>
                      ) : (
                        <>
                          <Button size="sm" onClick={() => setStudioOpen(true)}>
                            <Upload className="h-3.5 w-3.5" />
                            {vi ? 'Chia sẻ sticker' : 'Share sticker'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onNavigate({ page: 'ai-request' })}
                          >
                            <Wand2 className="h-3.5 w-3.5 text-[#D92D32]" />
                            {vi ? 'Tạo sticker AI' : 'AI sticker'}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {visibleStickers.map((stk) => {
                      const isCopied = copiedKey === `stk-${stk.code}`;
                      return (
                        <article
                          key={stk.code}
                          className="group flex flex-col rounded-2xl border border-[#EAE0D2] bg-white p-3 transition-colors hover:border-[#D92D32]/60"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewSticker(stk)}
                            className="checkerboard-bg flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2]/80 p-2.5 cursor-pointer"
                            aria-label={`${vi ? 'Xem sticker' : 'Preview sticker'} ${stk.name}`}
                          >
                            <img
                              src={stk.imageDataUrl}
                              alt={stk.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                            />
                          </button>

                          <h3 className="mt-2.5 truncate text-xs font-semibold text-[#252525]">
                            {stk.name}
                          </h3>
                          <p className="truncate text-[11px] text-[#7A685F]">{stk.authorName}</p>

                          <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-[#F4EAE0] pt-2">
                            <button
                              type="button"
                              onClick={() => void handleCopy(stk.code, `stk-${stk.code}`)}
                              title={vi ? 'Sao chép mã sticker' : 'Copy sticker code'}
                              className="inline-flex min-w-0 items-center gap-1 font-mono text-[11px] font-medium text-[#9F1D25] hover:underline cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3 shrink-0 text-emerald-700" />
                              ) : (
                                <Copy className="h-3 w-3 shrink-0 opacity-70" />
                              )}
                              <span className="truncate">{stk.code}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadSticker(stk)}
                              aria-label={`${vi ? 'Tải PNG' : 'Download PNG'} ${stk.name}`}
                              title={vi ? 'Tải PNG' : 'Download PNG'}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#665E57] transition-colors hover:bg-[#FFF5E8] hover:text-[#252525] cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Template Preview Dialog */}
      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
      >
        <DialogContent className="max-w-xl">
          {previewTemplate && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {vi ? previewTemplate.name : previewTemplate.nameEn}
                </DialogTitle>
                <DialogDescription>
                  {t.tools[previewTemplate.category].name}
                  {' · '}
                  {previewTemplate.source === 'admin'
                    ? 'Admin'
                    : previewTemplate.authorName || (vi ? 'Ẩn danh' : 'Anonymous')}
                  {' · '}
                  {previewTemplate.canvasWidth} × {previewTemplate.canvasHeight} px
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 p-6">
                <div className="flex max-h-[52vh] items-center justify-center overflow-hidden rounded-xl bg-[#F5ECE0] p-4">
                  <TemplateThumbnail
                    template={previewTemplate}
                    className="max-h-[46vh] max-w-full rounded shadow-md"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button variant="outline" onClick={() => setPreviewTemplate(null)}>
                    {vi ? 'Đóng' : 'Close'}
                  </Button>
                  <Button
                    onClick={() => {
                      const target = previewTemplate;
                      setPreviewTemplate(null);
                      onNavigate({
                        page: 'editor',
                        tool: target.category,
                        templateId: target.id,
                      });
                    }}
                  >
                    <Palette className="h-4 w-4" />
                    {vi ? 'Mở trong trình sửa' : 'Open in editor'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Sticker Preview Dialog */}
      <Dialog
        open={Boolean(previewSticker)}
        onOpenChange={(open) => {
          if (!open) setPreviewSticker(null);
        }}
      >
        <DialogContent className="max-w-md">
          {previewSticker && (
            <>
              <DialogHeader>
                <DialogTitle>{previewSticker.name}</DialogTitle>
                <DialogDescription>
                  {previewSticker.authorName}
                  {' · '}
                  {previewSticker.width} × {previewSticker.height} px
                  {previewSticker.createdAtMs
                    ? ` · ${formatShortDate(previewSticker.createdAtMs, vi)}`
                    : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 p-6">
                <div className="checkerboard-bg mx-auto flex h-64 w-64 max-w-full items-center justify-center overflow-hidden rounded-2xl border border-[#EAE0D2] p-4">
                  <img
                    src={previewSticker.imageDataUrl}
                    alt={previewSticker.name}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] px-4 py-2.5">
                  <span className="font-mono text-sm font-bold text-[#9F1D25]">
                    {previewSticker.code}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(previewSticker.code, `dlg-${previewSticker.code}`)
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#252525] hover:bg-white cursor-pointer"
                  >
                    {copiedKey === `dlg-${previewSticker.code}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === `dlg-${previewSticker.code}`
                      ? vi
                        ? 'Đã chép'
                        : 'Copied'
                      : vi
                        ? 'Chép mã'
                        : 'Copy code'}
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-[#6E5D55]">
                  {vi
                    ? 'Mẹo: Dán mã này vào mục Sticker cộng đồng trong trình chỉnh sửa để chèn trực tiếp vào thiết kế.'
                    : 'Tip: Paste this code into Community Stickers inside the editor to place it right onto your design.'}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setPreviewSticker(null);
                      onNavigate({ page: 'editor', tool: 'avatar' });
                    }}
                  >
                    <Palette className="h-4 w-4" />
                    {vi ? 'Mở trình sửa' : 'Open editor'}
                  </Button>
                  <Button onClick={() => handleDownloadSticker(previewSticker)}>
                    <Download className="h-4 w-4" />
                    {vi ? 'Tải PNG' : 'Download PNG'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Share Sticker Modals */}
      <StickerStudioModal
        open={studioOpen}
        onOpenChange={setStudioOpen}
        initialImageUrl={null}
        onInsertSticker={() => {
          setStudioOpen(false);
        }}
        onPublishSticker={(stk) => {
          setStudioOpen(false);
          setPublishDraft({
            name: stk.name,
            imageSrc: stk.dataUrl,
            hasTransparentBg: true,
          });
          setPublishOpen(true);
        }}
      />

      <PublishStickerModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        sticker={publishDraft}
      />
    </div>
  );
}
