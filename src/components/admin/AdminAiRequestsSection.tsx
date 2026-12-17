import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Scissors,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import type {
  AiRequestRecord,
  AiRequestStatusValue,
} from '../../core/firebase/aiRequestService';
import type {
  PublicStickerRecord,
  PublicTemplateRecord,
} from '../../core/firebase/communityService';
import { AI_REQUEST_ADMIN_NOTE_MAX_LEN } from '../../core/firebase/sanitize';
import { triggerDownload } from '../../core/image-processing/imageUtils';
import { formatShortAnonymousId } from '../../core/storage/anonymousId';
import type { ToolCategory } from '../../types';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

export type AiStatusFilter = AiRequestStatusValue | 'all';

interface AdminAiRequestsSectionProps {
  requests: AiRequestRecord[];
  templates: PublicTemplateRecord[];
  stickers: PublicStickerRecord[];
  search: string;
  busyId: string | null;
  onUpdateStatus: (
    req: AiRequestRecord,
    patch: {
      status: AiRequestStatusValue;
      adminNote?: string;
      resultTemplateId?: string;
      resultStickerCode?: string;
    },
    toastMsg: string
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  onCreateTemplateFromRequest: (req: AiRequestRecord) => void;
  onCreateStickerFromRequest: (req: AiRequestRecord) => void;
  onOpenTemplateEditor: (tool: ToolCategory, templateId: string) => void;
  onClearSearch: () => void;
}

function formatTime(ms: number, vi: boolean): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function AdminAiRequestsSection({
  requests,
  templates,
  stickers,
  search,
  busyId,
  onUpdateStatus,
  onDelete,
  onCreateTemplateFromRequest,
  onCreateStickerFromRequest,
  onOpenTemplateEditor,
  onClearSearch,
}: AdminAiRequestsSectionProps) {
  const { t, lang } = useI18n();
  const vi = lang === 'vi';

  const [statusFilter, setStatusFilter] = useState<AiStatusFilter>('pending');
  const [kindFilter, setKindFilter] = useState<'all' | 'template' | 'sticker'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<{ src: string; title: string } | null>(null);

  // Fulfill by linking an existing template/sticker
  const [linkTarget, setLinkTarget] = useState<AiRequestRecord | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [selectedStickerCode, setSelectedStickerCode] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  // Decline modal
  const [declineTarget, setDeclineTarget] = useState<AiRequestRecord | null>(null);
  const [declineNote, setDeclineNote] = useState('');
  const [savingDecline, setSavingDecline] = useState(false);

  const counts = useMemo(() => {
    const out = { pending: 0, in_progress: 0, completed: 0, rejected: 0, all: requests.length };
    for (const r of requests) out[r.status] += 1;
    return out;
  }, [requests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.prompt.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.desiredStickerCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, kindFilter, search]);

  const approvedTemplates = useMemo(
    () => templates.filter((tpl) => tpl.status === 'approved'),
    [templates]
  );
  const approvedStickers = useMemo(
    () => stickers.filter((stk) => stk.status === 'approved'),
    [stickers]
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const openLinkModal = (req: AiRequestRecord) => {
    setConfirmDeleteId(null);
    setLinkTarget(req);
    setSelectedTemplateId(req.resultTemplateId || approvedTemplates[0]?.id || templates[0]?.id || '');
    setSelectedStickerCode(
      req.resultStickerCode || approvedStickers[0]?.code || stickers[0]?.code || ''
    );
    setAdminNote(req.adminNote ?? '');
  };

  const handleConfirmLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTarget || savingLink) return;
    setSavingLink(true);
    try {
      const ok = await onUpdateStatus(
        linkTarget,
        {
          status: 'completed',
          adminNote,
          ...(linkTarget.kind === 'template'
            ? { resultTemplateId: selectedTemplateId }
            : { resultStickerCode: selectedStickerCode }),
        },
        vi ? 'Đã hoàn thành và gắn kết quả cho yêu cầu AI.' : 'AI request marked completed.'
      );
      if (ok) setLinkTarget(null);
    } finally {
      setSavingLink(false);
    }
  };

  const handleConfirmDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineTarget || savingDecline) return;
    setSavingDecline(true);
    try {
      const ok = await onUpdateStatus(
        declineTarget,
        { status: 'rejected', adminNote: declineNote },
        vi ? 'Đã từ chối yêu cầu AI.' : 'AI request declined.'
      );
      if (ok) {
        setDeclineTarget(null);
        setDeclineNote('');
      }
    } finally {
      setSavingDecline(false);
    }
  };

  const statusMeta = (st: AiRequestStatusValue) => {
    if (st === 'completed') return { text: vi ? 'Hoàn thành' : 'Completed', cls: 'text-emerald-700' };
    if (st === 'in_progress') return { text: vi ? 'Đang làm' : 'In progress', cls: 'text-[#1D4ED8]' };
    if (st === 'rejected') return { text: vi ? 'Từ chối' : 'Declined', cls: 'text-[#D92D32]' };
    return { text: vi ? 'Chờ xử lý' : 'Pending', cls: 'text-amber-700' };
  };

  const hasFilters = Boolean(search.trim()) || kindFilter !== 'all';

  return (
    <div className="mt-4 space-y-5">
      {/* Sub-filter row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-medium">
          {(
            [
              { id: 'pending', label: vi ? 'Chờ xử lý' : 'Pending' },
              { id: 'in_progress', label: vi ? 'Đang làm' : 'In progress' },
              { id: 'completed', label: vi ? 'Hoàn thành' : 'Completed' },
              { id: 'rejected', label: vi ? 'Từ chối' : 'Declined' },
              { id: 'all', label: vi ? 'Tất cả' : 'All' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setConfirmDeleteId(null);
              }}
              className={`rounded-lg px-3 py-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          ))}
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | 'template' | 'sticker')}
          aria-label={vi ? 'Lọc loại yêu cầu' : 'Filter request kind'}
          className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
        >
          <option value="all">{vi ? 'Mọi loại' : 'All types'}</option>
          <option value="template">Template</option>
          <option value="sticker">Sticker</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white py-16 text-center text-sm text-[#6E5D55]">
          <p>
            {hasFilters
              ? vi
                ? 'Không tìm thấy yêu cầu AI phù hợp.'
                : 'No matching AI requests.'
              : vi
                ? 'Không có yêu cầu AI nào trong mục này.'
                : 'No AI requests in this queue.'}
          </p>
          {hasFilters ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setKindFilter('all');
                onClearSearch();
              }}
            >
              {vi ? 'Xóa bộ lọc' : 'Clear filters'}
            </Button>
          ) : statusFilter === 'pending' && counts.all > 0 ? (
            <Button size="sm" variant="outline" onClick={() => setStatusFilter('all')}>
              {vi ? `Xem tất cả (${counts.all})` : `View all (${counts.all})`}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filtered.map((req) => {
            const st = statusMeta(req.status);
            const isBusy = busyId === `req:${req.id}`;
            const confirmingDelete = confirmDeleteId === req.id;

            return (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F0DCC7] bg-white p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#6E5D55]">
                      {req.kind === 'template'
                        ? `Template${req.category ? ` · ${t.tools[req.category].short}` : ''}${
                            req.aspectRatio ? ` · ${req.aspectRatio}` : ''
                          }`
                        : `Sticker${req.desiredStickerCode ? ` · ${req.desiredStickerCode}` : ''}`}
                    </span>
                    <span className={`font-semibold ${st.cls}`}>{st.text}</span>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[#2B211E]">{req.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E5D55] tabular-nums">
                      <span>{req.authorName}</span>
                      <span className="font-mono text-[11px]">
                        · {formatShortAnonymousId(req.deviceId || 'anon')}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(`id:${req.id}`, req.id)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                      >
                        · {req.id}
                        {copiedKey === `id:${req.id}` ? (
                          <Check className="h-3 w-3 text-emerald-700" />
                        ) : (
                          <Copy className="h-3 w-3 opacity-70" />
                        )}
                      </button>
                      {req.createdAtMs ? <span>· {formatTime(req.createdAtMs, vi)}</span> : null}
                    </div>
                    {req.styles.length > 0 && (
                      <p className="mt-1 text-[11px] text-[#7A685F]">{req.styles.join(' · ')}</p>
                    )}
                  </div>

                  {/* Prompt block */}
                  <div className="rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#6E5D55]">Prompt</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(`prompt:${req.id}`, req.prompt)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                      >
                        {copiedKey === `prompt:${req.id}` ? (
                          <Check className="h-3 w-3 text-emerald-700" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedKey === `prompt:${req.id}`
                          ? vi
                            ? 'Đã chép'
                            : 'Copied'
                          : vi
                            ? 'Chép prompt'
                            : 'Copy prompt'}
                      </button>
                    </div>
                    <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#2B211E] editor-scroll">
                      {req.prompt}
                    </p>
                  </div>

                  {req.userNote && (
                    <p className="text-xs text-[#6E5D55]">
                      <span className="font-semibold text-[#2B211E]">
                        {vi ? 'Ghi chú: ' : 'Note: '}
                      </span>
                      {req.userNote}
                    </p>
                  )}

                  {/* Reference images */}
                  {req.referenceImages.length > 0 && (
                    <div className="flex flex-wrap gap-2.5">
                      {req.referenceImages.map((src, idx) => (
                        <div
                          key={idx}
                          className="group relative h-20 w-20 overflow-hidden rounded-xl border border-[#EAE0D2] bg-[#FFF2E4]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({ src, title: `${req.title} (#${idx + 1})` })
                            }
                            className="h-full w-full cursor-pointer"
                          >
                            <img
                              src={src}
                              alt={`${req.title} ref ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerDownload(src, `${req.id}-ref-${idx + 1}.png`)}
                            title={vi ? 'Tải ảnh mẫu' : 'Download reference'}
                            aria-label={vi ? 'Tải ảnh mẫu' : 'Download reference'}
                            className="absolute bottom-1 right-1 rounded-md bg-[#252525]/75 p-1 text-white hover:bg-[#D92D32] cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {req.adminNote && (
                    <p className="text-xs text-[#9F1D25]">
                      <span className="font-semibold">Admin: </span>
                      {req.adminNote}
                    </p>
                  )}

                  {req.status === 'completed' && (req.resultTemplateId || req.resultStickerCode) && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {req.resultTemplateId && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTemplateEditor(req.category ?? 'avatar', req.resultTemplateId!)
                          }
                          className="font-semibold hover:underline cursor-pointer"
                        >
                          {vi ? 'Mở template đã gắn' : 'Open linked template'} ({req.resultTemplateId})
                        </button>
                      )}
                      {req.resultStickerCode && (
                        <span className="font-mono font-semibold">
                          Sticker: {req.resultStickerCode}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F2E6D8] pt-3">
                  {req.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        void onUpdateStatus(
                          req,
                          { status: 'in_progress' },
                          vi ? 'Đã chuyển sang Đang làm.' : 'Marked in progress.'
                        )
                      }
                    >
                      <Play className="h-3.5 w-3.5" />
                      {vi ? 'Nhận làm' : 'Start'}
                    </Button>
                  )}

                  {req.kind === 'template' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      onClick={() => onCreateTemplateFromRequest(req)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {vi ? 'Tạo template' : 'Create template'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      onClick={() => onCreateStickerFromRequest(req)}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      {vi ? 'Tạo sticker' : 'Create sticker'}
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() => openLinkModal(req)}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {vi ? 'Gắn có sẵn' : 'Link existing'}
                  </Button>

                  {req.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setDeclineTarget(req);
                        setDeclineNote(req.adminNote ?? '');
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {vi ? 'Từ chối' : 'Decline'}
                    </Button>
                  )}

                  {confirmingDelete ? (
                    <div className="flex w-full items-center gap-1.5 pt-1">
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isBusy}
                        onClick={() => void onDelete(req.id)}
                        className="flex-1"
                      >
                        {vi ? 'Xác nhận xóa yêu cầu' : 'Confirm delete'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                        {vi ? 'Hủy' : 'Cancel'}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="iconSm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(req.id)}
                      title={vi ? 'Xóa yêu cầu' : 'Delete request'}
                      aria-label={vi ? 'Xóa yêu cầu' : 'Delete request'}
                      className="ml-auto text-[#6E5D55] hover:text-[#D92D32]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Link existing result & complete modal */}
      <Dialog
        open={Boolean(linkTarget)}
        onOpenChange={(o) => {
          if (!o && !savingLink) setLinkTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {vi ? 'Gắn kết quả & Hoàn thành' : 'Link result & complete'}
            </DialogTitle>
          </DialogHeader>
          {linkTarget && (
            <form onSubmit={(e) => void handleConfirmLink(e)} className="space-y-4 p-6">
              {linkTarget.kind === 'template' ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Chọn Template trả về' : 'Select Template'}
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-3 text-sm text-[#252525] focus:border-[#D92D32] focus:outline-none"
                    required
                  >
                    <option value="">{vi ? '-- Chọn template --' : '-- Choose template --'}</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.status === 'approved' ? 'OK' : tpl.status})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Chọn mã Sticker trả về' : 'Select Sticker code'}
                  </label>
                  <select
                    value={selectedStickerCode}
                    onChange={(e) => setSelectedStickerCode(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-3 font-mono text-sm text-[#252525] focus:border-[#D92D32] focus:outline-none"
                    required
                  >
                    <option value="">{vi ? '-- Chọn sticker --' : '-- Choose sticker --'}</option>
                    {stickers.map((stk) => (
                      <option key={stk.code} value={stk.code}>
                        {stk.code} — {stk.name} ({stk.status === 'approved' ? 'OK' : stk.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Lời nhắn cho người gửi (tùy chọn)' : 'Note for requester (optional)'}
                </label>
                <Input
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  maxLength={AI_REQUEST_ADMIN_NOTE_MAX_LEN}
                  placeholder={vi ? 'Đã dựng xong mẫu như bạn yêu cầu!' : 'Your template is ready!'}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingLink}
                  onClick={() => setLinkTarget(null)}
                >
                  {vi ? 'Hủy' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  disabled={
                    savingLink ||
                    (linkTarget.kind === 'template' ? !selectedTemplateId : !selectedStickerCode)
                  }
                >
                  {savingLink && <Loader2 className="h-4 w-4 animate-spin" />}
                  {vi ? 'Hoàn thành' : 'Mark completed'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Decline modal */}
      <Dialog
        open={Boolean(declineTarget)}
        onOpenChange={(o) => {
          if (!o && !savingDecline) setDeclineTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {vi ? `Từ chối "${declineTarget?.title ?? ''}"` : `Decline "${declineTarget?.title ?? ''}"`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmDecline(e)} className="space-y-4 p-6">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#252525]">
                {vi ? 'Lý do (tùy chọn)' : 'Reason (optional)'}
              </label>
              <Input
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                maxLength={AI_REQUEST_ADMIN_NOTE_MAX_LEN}
                placeholder={vi ? 'Ví dụ: Prompt chưa rõ nội dung...' : 'e.g. Prompt needs more detail...'}
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingDecline}
                onClick={() => setDeclineTarget(null)}
              >
                {vi ? 'Hủy' : 'Cancel'}
              </Button>
              <Button type="submit" variant="danger" disabled={savingDecline}>
                {savingDecline && <Loader2 className="h-4 w-4 animate-spin" />}
                {vi ? 'Xác nhận' : 'Confirm'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Zoom reference image */}
      <Dialog open={Boolean(zoomImage)} onOpenChange={(o) => !o && setZoomImage(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{zoomImage?.title}</DialogTitle>
          </DialogHeader>
          {zoomImage && (
            <div className="space-y-4 p-6">
              <div className="flex max-h-[60vh] items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2] bg-[#FFF2E4] p-3">
                <img
                  src={zoomImage.src}
                  alt={zoomImage.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[54vh] max-w-full rounded object-contain"
                />
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerDownload(zoomImage.src, 'reference-image.png')}
                >
                  <Download className="h-3.5 w-3.5" />
                  {vi ? 'Tải ảnh xuống' : 'Download'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
