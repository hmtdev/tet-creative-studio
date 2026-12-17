import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useToast } from '../../app/providers/ToastProvider';
import type { AppRoute } from '../../app/routes';
import {
  deleteAiRequestAdmin,
  listAllAiRequestsAdmin,
  updateAiRequestAdmin,
  type AiRequestRecord,
  type AiRequestStatusValue,
} from '../../core/firebase/aiRequestService';
import {
  deletePublicTemplateAdmin,
  deleteStickerAndReleaseCode,
  listAllStickersAdmin,
  listAllTemplatesAdmin,
  moderateSticker,
  updatePublicStickerAdmin,
  updatePublicTemplateAdmin,
  type ModerationStatus,
  type PublicStickerRecord,
  type PublicTemplateRecord,
} from '../../core/firebase/communityService';
import { formatAuthError, formatFirestoreError } from '../../core/firebase/errorMessages';
import {
  AUTHOR_NAME_MAX_LEN,
  REJECTION_REASON_MAX_LEN,
  STICKER_NAME_MAX_LEN,
  TEMPLATE_NAME_MAX_LEN,
} from '../../core/firebase/sanitize';
import { fileToDataUrl } from '../../core/image-processing/imageUtils';
import { STUDIO_IMAGES } from '../../data/assets';
import { TOOL_ORDER } from '../../data/i18n';
import type { SessionSticker, ToolCategory } from '../../types';
import {
  PublishStickerModal,
  type StickerDraftForPublish,
} from '../community/PublishStickerModal';
import { StickerStudioModal } from '../sticker/StickerStudioModal';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { AdminAiRequestsSection } from './AdminAiRequestsSection';
import { AdminCatalogSection } from './AdminCatalogSection';

interface AdminPageProps {
  onNavigate: (route: AppRoute) => void;
}

type SectionTab = 'stickers' | 'templates' | 'catalog' | 'ai-requests';
type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';
type CategoryFilter = 'all' | ToolCategory;
type SourceFilter = 'all' | 'community' | 'admin';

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

export function AdminPage({ onNavigate }: AdminPageProps) {
  const { t, lang } = useI18n();
  const {
    authReady,
    checkingAdmin,
    user,
    isAdmin,
    signingIn,
    signInAdmin,
    signOutAdmin,
    refreshCommunity,
    refreshCatalog,
  } = useCommunity();
  const { notify } = useToast();
  const vi = lang === 'vi';

  const [section, setSection] = useState<SectionTab>('stickers');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [search, setSearch] = useState('');

  const [stickers, setStickers] = useState<PublicStickerRecord[]>([]);
  const [templates, setTemplates] = useState<PublicTemplateRecord[]>([]);
  const [aiRequests, setAiRequests] = useState<AiRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogReloadToken, setCatalogReloadToken] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Header action dropdowns
  const [openMenu, setOpenMenu] = useState<'sticker' | 'template' | null>(null);

  // Inline confirm delete & reject reason state
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'stickers' | 'templates';
    id: string;
    label: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // Edit metadata modals
  const [editSticker, setEditSticker] = useState<{
    code: string;
    name: string;
    authorName: string;
  } | null>(null);
  const [editTemplate, setEditTemplate] = useState<{
    id: string;
    name: string;
    nameEn: string;
    category: ToolCategory;
    source: 'community' | 'admin';
    authorName: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Synced zoom preview IDs (derived from live arrays so modal stays fresh)
  const [previewStickerCode, setPreviewStickerCode] = useState<string | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);

  // Sticker Studio & quick sticker upload
  const [stickerStudioOpen, setStickerStudioOpen] = useState(false);
  const [studioInitialSrc, setStudioInitialSrc] = useState<string | null>(null);
  const [studioInitialName, setStudioInitialName] = useState('');
  const [fulfillingStickerReq, setFulfillingStickerReq] = useState<AiRequestRecord | null>(null);
  const [uploadDraft, setUploadDraft] = useState<StickerDraftForPublish | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewSticker = useMemo(
    () => (previewStickerCode ? stickers.find((s) => s.code === previewStickerCode) ?? null : null),
    [previewStickerCode, stickers]
  );

  const previewTemplate = useMemo(
    () => (previewTemplateId ? templates.find((tpl) => tpl.id === previewTemplateId) ?? null : null),
    [previewTemplateId, templates]
  );

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [stk, tpl, reqs] = await Promise.all([
        listAllStickersAdmin(200),
        listAllTemplatesAdmin(200),
        listAllAiRequestsAdmin(150),
      ]);
      setStickers(stk);
      setTemplates(tpl);
      setAiRequests(reqs);
      setCatalogReloadToken((n) => n + 1);
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể tải danh sách kiểm duyệt.' : 'Failed to load moderation queue.',
          vi
        ),
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify, vi]);

  useEffect(() => {
    if (authReady && !checkingAdmin && isAdmin) {
      void loadAdminData();
    } else if (authReady && !checkingAdmin && !isAdmin) {
      setStickers([]);
      setTemplates([]);
      setAiRequests([]);
      setFulfillingStickerReq(null);
      setConfirmDeleteKey(null);
      setRejectTarget(null);
      setEditSticker(null);
      setEditTemplate(null);
      setPreviewStickerCode(null);
      setPreviewTemplateId(null);
      setOpenMenu(null);
    }
  }, [authReady, checkingAdmin, isAdmin, loadAdminData]);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu]);

  const handleSwitchSection = (next: SectionTab, nextStatus?: StatusFilter) => {
    if (next !== section) {
      setSection(next);
      setSearch('');
      setCategoryFilter('all');
      setSourceFilter('all');
    }
    if (nextStatus) setStatusFilter(nextStatus);
    setConfirmDeleteKey(null);
  };

  const handleLogin = async () => {
    setAuthError(null);
    try {
      await signInAdmin();
    } catch (err) {
      const msg = formatAuthError(err, vi);
      if (msg) setAuthError(msg);
    }
  };

  const counts = useMemo(() => {
    const stickerCounts = { pending: 0, approved: 0, rejected: 0, all: stickers.length };
    for (const s of stickers) stickerCounts[s.status] += 1;
    const templateCounts = { pending: 0, approved: 0, rejected: 0, all: templates.length };
    for (const tpl of templates) templateCounts[tpl.status] += 1;
    const aiCounts = { pending: 0, in_progress: 0, completed: 0, rejected: 0, all: aiRequests.length };
    for (const req of aiRequests) aiCounts[req.status] += 1;
    return { sticker: stickerCounts, template: templateCounts, ai: aiCounts };
  }, [stickers, templates, aiRequests]);

  const filteredStickers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stickers.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q)
      );
    });
  }, [stickers, statusFilter, search]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (statusFilter !== 'all' && tpl.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (sourceFilter !== 'all' && tpl.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.nameEn.toLowerCase().includes(q) ||
        tpl.authorName.toLowerCase().includes(q) ||
        tpl.id.toLowerCase().includes(q)
      );
    });
  }, [templates, statusFilter, categoryFilter, sourceFilter, search]);

  const handleStickerStatus = async (
    code: string,
    status: ModerationStatus,
    reason = ''
  ): Promise<boolean> => {
    setConfirmDeleteKey(null);
    setBusyId(`stk:${code}`);
    try {
      await moderateSticker(code, status, reason);
      setStickers((prev) =>
        prev.map((s) =>
          s.code === code
            ? {
                ...s,
                status,
                rejectionReason: status === 'rejected' ? reason : '',
                updatedAtMs: Date.now(),
              }
            : s
        )
      );
      void refreshCommunity();
      notify(
        status === 'approved'
          ? vi
            ? `Đã duyệt sticker "${code}" lên web.`
            : `Approved sticker "${code}".`
          : vi
            ? `Đã từ chối/ẩn sticker "${code}".`
            : `Rejected sticker "${code}".`,
        'success'
      );
      return true;
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể cập nhật trạng thái sticker.' : 'Failed to update sticker.',
          vi
        ),
        'error'
      );
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSticker = async (code: string) => {
    setBusyId(`stk:${code}`);
    try {
      await deleteStickerAndReleaseCode(code);
      setStickers((prev) => prev.filter((s) => s.code !== code));
      setConfirmDeleteKey(null);
      if (previewStickerCode === code) setPreviewStickerCode(null);
      void refreshCommunity();
      notify(
        vi ? `Đã xóa sticker và trả lại mã "${code}".` : `Deleted sticker and released "${code}".`,
        'success'
      );
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể xóa sticker.' : 'Failed to delete sticker.',
          vi
        ),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleTemplatePatch = async (
    id: string,
    patch: Parameters<typeof updatePublicTemplateAdmin>[1],
    toastMsg?: string
  ): Promise<boolean> => {
    setConfirmDeleteKey(null);
    setBusyId(`tpl:${id}`);
    try {
      await updatePublicTemplateAdmin(id, patch);
      setTemplates((prev) =>
        prev.map((tpl) => {
          if (tpl.id !== id) return tpl;
          return {
            ...tpl,
            ...(patch.name !== undefined ? { name: patch.name.trim() || tpl.name } : {}),
            ...(patch.nameEn !== undefined ? { nameEn: patch.nameEn.trim() || tpl.nameEn } : {}),
            ...(patch.category !== undefined ? { category: patch.category } : {}),
            ...(patch.source !== undefined ? { source: patch.source } : {}),
            ...(patch.authorName !== undefined
              ? { authorName: patch.authorName.trim() || 'Ẩn danh' }
              : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.featured !== undefined ? { featured: Boolean(patch.featured) } : {}),
            ...(patch.trending !== undefined ? { trending: Boolean(patch.trending) } : {}),
            ...(patch.rejectionReason !== undefined
              ? { rejectionReason: patch.rejectionReason }
              : {}),
            updatedAtMs: Date.now(),
          };
        })
      );
      void refreshCommunity();
      if (toastMsg) notify(toastMsg, 'success');
      return true;
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể cập nhật template.' : 'Failed to update template.',
          vi
        ),
        'error'
      );
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    setBusyId(`tpl:${id}`);
    try {
      await deletePublicTemplateAdmin(id);
      setTemplates((prev) => prev.filter((tpl) => tpl.id !== id));
      setConfirmDeleteKey(null);
      if (previewTemplateId === id) setPreviewTemplateId(null);
      void refreshCommunity();
      notify(vi ? 'Đã xóa template.' : 'Template deleted.', 'success');
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể xóa template.' : 'Failed to delete template.',
          vi
        ),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || rejecting) return;
    setRejecting(true);
    const reason = rejectReason.trim();
    try {
      const ok =
        rejectTarget.kind === 'stickers'
          ? await handleStickerStatus(rejectTarget.id, 'rejected', reason)
          : await handleTemplatePatch(
              rejectTarget.id,
              { status: 'rejected', rejectionReason: reason, trending: false, featured: false },
              vi ? 'Đã từ chối/ẩn template.' : 'Template rejected.'
            );
      if (ok) {
        setRejectTarget(null);
        setRejectReason('');
      }
    } finally {
      setRejecting(false);
    }
  };

  const handleSaveEditSticker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSticker || savingEdit) return;
    const cleanName = editSticker.name.trim().slice(0, STICKER_NAME_MAX_LEN) || 'Sticker Tết';
    const cleanAuthor = editSticker.authorName.trim().slice(0, AUTHOR_NAME_MAX_LEN) || 'Ẩn danh';
    setSavingEdit(true);
    setBusyId(`stk:${editSticker.code}`);
    try {
      await updatePublicStickerAdmin(editSticker.code, {
        name: cleanName,
        authorName: cleanAuthor,
      });
      setStickers((prev) =>
        prev.map((s) =>
          s.code === editSticker.code
            ? { ...s, name: cleanName, authorName: cleanAuthor, updatedAtMs: Date.now() }
            : s
        )
      );
      void refreshCommunity();
      notify(vi ? 'Đã cập nhật thông tin sticker.' : 'Sticker details updated.', 'success');
      setEditSticker(null);
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể cập nhật thông tin sticker.' : 'Failed to update sticker details.',
          vi
        ),
        'error'
      );
    } finally {
      setSavingEdit(false);
      setBusyId(null);
    }
  };

  const handleSaveEditTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTemplate || savingEdit) return;
    const cleanName = editTemplate.name.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || 'Mẫu Tết';
    const cleanNameEn =
      editTemplate.nameEn.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || cleanName;
    const cleanAuthor =
      editTemplate.authorName.trim().slice(0, AUTHOR_NAME_MAX_LEN) ||
      (editTemplate.source === 'admin' ? 'Admin' : 'Ẩn danh');
    setSavingEdit(true);
    try {
      const ok = await handleTemplatePatch(
        editTemplate.id,
        {
          name: cleanName,
          nameEn: cleanNameEn,
          category: editTemplate.category,
          source: editTemplate.source,
          authorName: cleanAuthor,
        },
        vi ? 'Đã cập nhật thông tin template.' : 'Template details updated.'
      );
      if (ok) setEditTemplate(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePickStickerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await fileToDataUrl(file, { maxDimension: 1024 });
      setUploadDraft({
        name: file.name.replace(/\.[^.]+$/, '').slice(0, STICKER_NAME_MAX_LEN) || 'Sticker Tết',
        imageSrc: res.dataUrl,
        hasTransparentBg: file.type === 'image/png' || file.type === 'image/webp',
      });
      setUploadModalOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi đọc ảnh.', 'error');
    }
  };

  const handleStickerStudioDone = (stk: SessionSticker) => {
    setStickerStudioOpen(false);
    setUploadDraft({
      name: fulfillingStickerReq?.title || stk.name,
      imageSrc: stk.dataUrl,
      hasTransparentBg: stk.hasTransparentBg,
      suggestedCode: fulfillingStickerReq?.desiredStickerCode,
      authorName: fulfillingStickerReq?.authorName,
    });
    setUploadModalOpen(true);
  };

  const handleUpdateAiRequest = async (
    req: AiRequestRecord,
    patch: {
      status: AiRequestStatusValue;
      adminNote?: string;
      resultTemplateId?: string;
      resultStickerCode?: string;
    },
    toastMsg: string
  ): Promise<boolean> => {
    setBusyId(`req:${req.id}`);
    try {
      await updateAiRequestAdmin(req.id, patch, {
        kind: req.kind,
        title: req.title,
        category: req.category,
      });
      setAiRequests((prev) =>
        prev.map((item) =>
          item.id === req.id
            ? {
                ...item,
                status: patch.status,
                ...(patch.adminNote !== undefined ? { adminNote: patch.adminNote.trim() } : {}),
                ...(patch.resultTemplateId !== undefined
                  ? { resultTemplateId: patch.resultTemplateId }
                  : {}),
                ...(patch.resultStickerCode !== undefined
                  ? { resultStickerCode: patch.resultStickerCode }
                  : {}),
                updatedAtMs: Date.now(),
              }
            : item
        )
      );
      notify(toastMsg, 'success');
      return true;
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể cập nhật yêu cầu AI.' : 'Failed to update AI request.',
          vi
        ),
        'error'
      );
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAiRequest = async (id: string) => {
    setBusyId(`req:${id}`);
    try {
      await deleteAiRequestAdmin(id);
      setAiRequests((prev) => prev.filter((item) => item.id !== id));
      notify(vi ? 'Đã xóa yêu cầu AI.' : 'AI request deleted.', 'success');
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể xóa yêu cầu AI.' : 'Failed to delete AI request.',
          vi
        ),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTemplateFromRequest = (req: AiRequestRecord) => {
    if (req.status === 'pending') {
      void updateAiRequestAdmin(
        req.id,
        { status: 'in_progress' },
        { kind: 'template', title: req.title, category: req.category }
      ).catch(() => {});
    }
    onNavigate({
      page: 'editor',
      tool: req.category ?? 'avatar',
      requestId: req.id,
    });
  };

  const handleCreateStickerFromRequest = (req: AiRequestRecord) => {
    setFulfillingStickerReq(req);
    setStudioInitialSrc(req.referenceImages[0] ?? null);
    setStudioInitialName(req.title);
    setStickerStudioOpen(true);
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const openRejectModal = (
    kind: 'stickers' | 'templates',
    id: string,
    label: string,
    currentReason = ''
  ) => {
    setConfirmDeleteKey(null);
    setRejectTarget({ kind, id, label });
    setRejectReason(currentReason);
  };

  const statusLabel = (st: ModerationStatus) => {
    if (st === 'approved') {
      return { text: vi ? 'Đã duyệt' : 'Approved', cls: 'text-emerald-700' };
    }
    if (st === 'rejected') {
      return { text: vi ? 'Từ chối' : 'Rejected', cls: 'text-[#D92D32]' };
    }
    return { text: vi ? 'Chờ duyệt' : 'Pending', cls: 'text-amber-700' };
  };

  if (!authReady || checkingAdmin) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-[#FFFBF4]">
        <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
      </div>
    );
  }

  // Sign-in gate
  if (!user) {
    return (
      <div className="flex min-h-[72vh] items-center justify-center bg-[#FFFBF4] px-4 py-14">
        <div className="w-full max-w-md rounded-[26px] border border-[#F0DCC7] bg-white p-8 text-center shadow-[0_6px_0_#F0DFCE]">
          <div className="mx-auto h-16 w-16 overflow-hidden rounded-2xl bg-[#D92D32] ring-2 ring-[#E7B84B]">
            <img
              src={STUDIO_IMAGES.goatIcon}
              alt="Tet Creative Studio Admin"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="mt-5 font-cute text-2xl font-extrabold text-[#2B211E]">
            {vi ? 'Đăng nhập Quản trị (Admin)' : 'Admin Sign In'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6E5D55]">
            {vi
              ? 'Người dùng bình thường không cần đăng nhập. Trang này chỉ dành cho Admin kiểm duyệt sticker, template và đăng mẫu mới.'
              : 'Regular visitors do not need an account. Sign in with your authorized Admin Google account to moderate submissions.'}
          </p>
          {authError && (
            <p className="mt-3 rounded-xl border border-[#D92D32]/25 bg-[#D92D32]/5 px-3 py-2 text-left text-xs leading-relaxed font-medium text-[#9F1D25]">
              {authError}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2.5">
            <Button
              size="lg"
              disabled={signingIn}
              onClick={() => void handleLogin()}
              className="w-full rounded-xl"
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {vi ? 'Đăng nhập bằng Google' : 'Sign in with Google'}
            </Button>
            <Button variant="ghost" onClick={() => onNavigate({ page: 'home' })}>
              {vi ? 'Quay lại trang chủ' : 'Back to home'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated but not Admin
  if (!isAdmin) {
    return (
      <div className="flex min-h-[72vh] items-center justify-center bg-[#FFFBF4] px-4 py-14">
        <div className="w-full max-w-md rounded-[26px] border border-[#F0DCC7] bg-white p-8 text-center shadow-[0_6px_0_#F0DFCE]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFEBE5] text-[#D92D32]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-cute text-2xl font-extrabold text-[#2B211E]">
            {vi ? 'Không có quyền Admin' : 'Admin access required'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6E5D55]">
            {vi
              ? `Tài khoản ${user.email ?? ''} chưa được cấp quyền quản trị.`
              : `The account ${user.email ?? ''} does not have administrator privileges.`}
          </p>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button variant="outline" onClick={() => void signOutAdmin()}>
              <LogOut className="h-4 w-4" />
              {vi ? 'Đổi tài khoản' : 'Sign out'}
            </Button>
            <Button onClick={() => onNavigate({ page: 'home' })}>
              {vi ? 'Về trang chủ' : 'Go home'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const activeCounts = section === 'stickers' ? counts.sticker : counts.template;
  const hasActiveFilters =
    Boolean(search.trim()) ||
    (section === 'templates' && (categoryFilter !== 'all' || sourceFilter !== 'all'));

  return (
    <div className="min-h-[75vh] bg-[#FFFBF4] py-10 text-[#2B211E] lg:py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9F1D25]">
              <ShieldCheck className="h-4 w-4" />
              Admin · {user.email}
            </p>
            <h1 className="mt-1 font-cute text-3xl font-extrabold tracking-tight sm:text-4xl">
              {vi ? 'Kiểm duyệt & Kho mẫu' : 'Moderation & Library'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => void handlePickStickerFile(e)}
            />

            <Button
              size="sm"
              variant="gold"
              onClick={() => onNavigate({ page: 'ai-request' })}
              className="rounded-xl"
            >
              <Wand2 className="h-4 w-4" />
              {vi ? 'Tạo bằng AI' : 'AI Studio'}
            </Button>

            {/* Add Sticker dropdown */}
            <div className="relative">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpenMenu((m) => (m === 'sticker' ? null : 'sticker'))}
                className="rounded-xl bg-white"
              >
                <ImagePlus className="h-4 w-4" />
                {vi ? 'Thêm sticker' : 'Add sticker'}
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </Button>
              {openMenu === 'sticker' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
                  <div className="absolute right-0 top-10 z-50 w-60 rounded-xl border border-[#EAE0D2] bg-white p-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        setFulfillingStickerReq(null);
                        setStudioInitialSrc(null);
                        setStudioInitialName('');
                        setStickerStudioOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                    >
                      <Scissors className="h-3.5 w-3.5 text-[#D92D32]" />
                      {vi ? 'Tạo & tách nền (Sticker Studio)' : 'Create & remove bg (Studio)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        fileRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#6E5D55]" />
                      {vi ? 'Tải nhanh ảnh có sẵn' : 'Quick upload image'}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* New Template 5-tool dropdown */}
            <div className="relative">
              <Button
                size="sm"
                variant="primary"
                onClick={() => setOpenMenu((m) => (m === 'template' ? null : 'template'))}
                className="rounded-xl"
              >
                <Plus className="h-4 w-4" />
                {vi ? 'Tạo mẫu mới' : 'New template'}
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </Button>
              {openMenu === 'template' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
                  <div className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-[#EAE0D2] bg-white p-1.5 shadow-xl">
                    {TOOL_ORDER.map((tool) => (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          onNavigate({ page: 'editor', tool });
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                      >
                        <span>{t.tools[tool].short}</span>
                        <span className="text-[11px] tabular-nums text-[#6E5D55]">
                          {t.tools[tool].size}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <Button
              size="iconSm"
              variant="outline"
              disabled={loading}
              onClick={() => void loadAdminData()}
              title={vi ? 'Làm mới' : 'Refresh'}
              aria-label={vi ? 'Làm mới' : 'Refresh'}
              className="rounded-xl bg-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void signOutAdmin()}
              className="text-[#6E5D55]"
            >
              <LogOut className="h-4 w-4" />
              {vi ? 'Đăng xuất' : 'Sign out'}
            </Button>
          </div>
        </div>

        {/* Clickable summary strip */}
        <div
          className={`mt-7 grid grid-cols-2 divide-x divide-y divide-[#EFE0CE] border-y border-[#EFE0CE] lg:divide-y-0 ${
            counts.ai.all > 0 ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
          }`}
        >
          {(
            [
              {
                label: vi ? 'Sticker chờ duyệt' : 'Pending stickers',
                value: counts.sticker.pending,
                accent: counts.sticker.pending > 0 ? 'text-amber-700' : 'text-[#2B211E]',
                targetSection: 'stickers' as const,
                targetStatus: 'pending' as const,
              },
              {
                label: vi ? 'Sticker đã duyệt' : 'Approved stickers',
                value: counts.sticker.approved,
                accent: 'text-emerald-700',
                targetSection: 'stickers' as const,
                targetStatus: 'approved' as const,
              },
              {
                label: vi ? 'Template chờ duyệt' : 'Pending templates',
                value: counts.template.pending,
                accent: counts.template.pending > 0 ? 'text-amber-700' : 'text-[#2B211E]',
                targetSection: 'templates' as const,
                targetStatus: 'pending' as const,
              },
              {
                label: vi ? 'Template đã duyệt' : 'Approved templates',
                value: counts.template.approved,
                accent: 'text-emerald-700',
                targetSection: 'templates' as const,
                targetStatus: 'approved' as const,
              },
              ...(counts.ai.all > 0
                ? [
                    {
                      label: vi ? 'Yêu cầu AI mới' : 'Pending AI requests',
                      value: counts.ai.pending,
                      accent: counts.ai.pending > 0 ? 'text-[#9F1D25]' : 'text-[#2B211E]',
                      targetSection: 'ai-requests' as const,
                      targetStatus: 'pending' as const,
                    },
                  ]
                : []),
            ]
          ).map((stat) => {
            const isSelected =
              section === stat.targetSection &&
              (stat.targetSection === 'ai-requests' || statusFilter === stat.targetStatus);
            return (
              <button
                key={stat.label}
                type="button"
                onClick={() => handleSwitchSection(stat.targetSection, stat.targetStatus)}
                className={`px-4 py-4 text-left transition-colors cursor-pointer first:pl-2 sm:first:pl-3 ${
                  isSelected ? 'bg-[#FFF2E4]/80' : 'hover:bg-[#FFF6EC]'
                }`}
              >
                <p className={`font-cute text-2xl font-extrabold tabular-nums ${stat.accent}`}>
                  {stat.value}
                </p>
                <p
                  className={`text-xs ${
                    isSelected ? 'font-semibold text-[#2B211E]' : 'text-[#6E5D55]'
                  }`}
                >
                  {stat.label}
                </p>
              </button>
            );
          })}
        </div>

        {/* Primary section switch + status filter + search */}
        <div className="mt-8 flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex flex-wrap rounded-xl border border-[#F0DCC7] bg-white p-1">
                <button
                  type="button"
                  onClick={() => handleSwitchSection('stickers')}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                    section === 'stickers'
                      ? 'bg-[#D92D32] text-white'
                      : 'text-[#6E5D55] hover:text-[#2B211E]'
                  }`}
                >
                  Sticker ({counts.sticker.all})
                  {counts.sticker.pending > 0 && (
                    <span
                      className={`ml-1.5 text-xs font-medium ${
                        section === 'stickers' ? 'text-[#FFE4A0]' : 'text-amber-700'
                      }`}
                    >
                      · {counts.sticker.pending} {vi ? 'chờ' : 'new'}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSection('templates')}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                    section === 'templates'
                      ? 'bg-[#D92D32] text-white'
                      : 'text-[#6E5D55] hover:text-[#2B211E]'
                  }`}
                >
                  Template ({counts.template.all})
                  {counts.template.pending > 0 && (
                    <span
                      className={`ml-1.5 text-xs font-medium ${
                        section === 'templates' ? 'text-[#FFE4A0]' : 'text-amber-700'
                      }`}
                    >
                      · {counts.template.pending} {vi ? 'chờ' : 'new'}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSection('catalog')}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    section === 'catalog'
                      ? 'bg-[#D92D32] text-white'
                      : 'text-[#6E5D55] hover:text-[#2B211E]'
                  }`}
                >
                  {vi ? 'Kho tài nguyên' : 'Catalog'}
                </button>
                {(counts.ai.all > 0 || section === 'ai-requests') && (
                  <button
                    type="button"
                    onClick={() => handleSwitchSection('ai-requests')}
                    className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                      section === 'ai-requests'
                        ? 'bg-[#D92D32] text-white'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    {vi ? 'Yêu cầu cũ' : 'Saved requests'} ({counts.ai.all})
                    {counts.ai.pending > 0 && (
                      <span
                        className={`ml-1.5 text-xs font-medium ${
                          section === 'ai-requests' ? 'text-[#FFE4A0]' : 'text-[#9F1D25]'
                        }`}
                      >
                        · {counts.ai.pending} {vi ? 'chờ' : 'new'}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {section !== 'ai-requests' && section !== 'catalog' && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-medium">
                {(
                  [
                    { id: 'pending', label: vi ? 'Chờ duyệt' : 'Pending' },
                    { id: 'approved', label: vi ? 'Đã duyệt' : 'Approved' },
                    { id: 'rejected', label: vi ? 'Từ chối' : 'Rejected' },
                    { id: 'all', label: vi ? 'Tất cả' : 'All' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setConfirmDeleteKey(null);
                    }}
                    className={`rounded-lg px-3 py-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    {tab.label} ({activeCounts[tab.id]})
                  </button>
                ))}
              </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {section === 'templates' && (
                <>
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value as CategoryFilter);
                      setConfirmDeleteKey(null);
                    }}
                    aria-label={vi ? 'Lọc danh mục' : 'Filter category'}
                    className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
                  >
                    <option value="all">{vi ? 'Mọi danh mục' : 'All categories'}</option>
                    {TOOL_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {t.tools[cat].short}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sourceFilter}
                    onChange={(e) => {
                      setSourceFilter(e.target.value as SourceFilter);
                      setConfirmDeleteKey(null);
                    }}
                    aria-label={vi ? 'Lọc nguồn' : 'Filter source'}
                    className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
                  >
                    <option value="all">{vi ? 'Mọi nguồn' : 'All sources'}</option>
                    <option value="community">{vi ? 'Người dùng gửi' : 'Community'}</option>
                    <option value="admin">Admin</option>
                  </select>
                </>
              )}
              {section !== 'catalog' && (
                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5D55]" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      section === 'stickers'
                        ? vi
                          ? 'Tìm mã, tên sticker...'
                          : 'Search code or name...'
                        : section === 'templates'
                          ? vi
                            ? 'Tìm tên mẫu, tác giả...'
                            : 'Search template or creator...'
                          : vi
                            ? 'Tìm tiêu đề, prompt, mã req...'
                            : 'Search title, prompt, code...'
                    }
                    className="pl-9"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content list */}
        {section === 'catalog' ? (
          <AdminCatalogSection
            reloadToken={catalogReloadToken}
            onCatalogChanged={() => void refreshCatalog()}
          />
        ) : loading && stickers.length === 0 && templates.length === 0 && aiRequests.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
          </div>
        ) : section === 'ai-requests' ? (
          <AdminAiRequestsSection
            requests={aiRequests}
            templates={templates}
            stickers={stickers}
            search={search}
            busyId={busyId}
            onUpdateStatus={handleUpdateAiRequest}
            onDelete={handleDeleteAiRequest}
            onCreateTemplateFromRequest={handleCreateTemplateFromRequest}
            onCreateStickerFromRequest={handleCreateStickerFromRequest}
            onOpenTemplateEditor={(tool, templateId) =>
              onNavigate({ page: 'editor', tool, templateId })
            }
            onClearSearch={() => setSearch('')}
          />
        ) : section === 'stickers' ? (
          filteredStickers.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white py-16 text-center text-sm text-[#6E5D55]">
              <p>
                {hasActiveFilters
                  ? vi
                    ? 'Không tìm thấy sticker phù hợp với bộ lọc hiện tại.'
                    : 'No stickers match your current search.'
                  : vi
                    ? 'Không có sticker nào trong mục này.'
                    : 'No stickers in this queue.'}
              </p>
              {hasActiveFilters ? (
                <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                  {vi ? 'Xóa bộ lọc' : 'Clear filters'}
                </Button>
              ) : statusFilter === 'pending' && activeCounts.all > 0 ? (
                <Button size="sm" variant="outline" onClick={() => setStatusFilter('all')}>
                  {vi ? `Xem tất cả (${activeCounts.all})` : `View all (${activeCounts.all})`}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStickers.map((stk) => {
                const st = statusLabel(stk.status);
                const key = `stk:${stk.code}`;
                const isBusy = busyId === key;
                const confirmingDelete = confirmDeleteKey === key;

                return (
                  <div
                    key={stk.code}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewStickerCode(stk.code)}
                      className="checkerboard-bg flex aspect-[4/3] w-full items-center justify-center p-4 cursor-pointer"
                    >
                      <img
                        src={stk.imageDataUrl}
                        alt={stk.name}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopy(stk.code)}
                            title={vi ? 'Chép mã sticker' : 'Copy code'}
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#9F1D25] hover:underline cursor-pointer"
                          >
                            {stk.code}
                            {copiedCode === stk.code ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3 opacity-70" />
                            )}
                          </button>
                          <span className={`text-xs font-semibold ${st.cls}`}>{st.text}</span>
                        </div>
                        <h3 className="truncate text-sm font-semibold text-[#2B211E]">{stk.name}</h3>
                        <p className="truncate text-xs text-[#6E5D55] tabular-nums">
                          {stk.authorName} · {stk.width}×{stk.height}
                          {stk.createdAtMs ? ` · ${formatTime(stk.createdAtMs, vi)}` : ''}
                        </p>
                        {stk.rejectionReason && (
                          <p className="text-xs text-[#D92D32]">
                            {vi ? 'Lý do: ' : 'Reason: '}
                            {stk.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F2E6D8] pt-3">
                        {stk.status !== 'approved' && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={isBusy}
                            onClick={() => void handleStickerStatus(stk.code, 'approved')}
                            className="flex-1"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {vi ? 'Duyệt' : 'Approve'}
                          </Button>
                        )}
                        {stk.status !== 'rejected' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => openRejectModal('stickers', stk.code, stk.code)}
                            className="flex-1"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {stk.status === 'approved'
                              ? vi
                                ? 'Ẩn'
                                : 'Hide'
                              : vi
                                ? 'Từ chối'
                                : 'Reject'}
                          </Button>
                        )}
                        <Button
                          size="iconSm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => {
                            setConfirmDeleteKey(null);
                            setEditSticker({
                              code: stk.code,
                              name: stk.name,
                              authorName: stk.authorName,
                            });
                          }}
                          title={vi ? 'Sửa thông tin' : 'Edit info'}
                          aria-label={vi ? 'Sửa thông tin sticker' : 'Edit sticker info'}
                          className="text-[#6E5D55] hover:text-[#2B211E]"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {confirmingDelete ? (
                          <div className="flex w-full items-center gap-1.5 pt-1">
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={isBusy}
                              onClick={() => void handleDeleteSticker(stk.code)}
                              className="flex-1"
                            >
                              {vi ? 'Xác nhận xóa & trả mã' : 'Confirm delete'}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDeleteKey(null)}
                            >
                              {vi ? 'Hủy' : 'Cancel'}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="iconSm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteKey(key)}
                            title={vi ? 'Xóa & trả lại mã' : 'Delete & release code'}
                            aria-label={vi ? 'Xóa sticker' : 'Delete sticker'}
                            className="text-[#6E5D55] hover:text-[#D92D32]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredTemplates.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white py-16 text-center text-sm text-[#6E5D55]">
            <p>
              {hasActiveFilters
                ? vi
                  ? 'Không tìm thấy template phù hợp với bộ lọc hiện tại.'
                  : 'No templates match your current filters.'
                : vi
                  ? 'Không có template nào trong mục này.'
                  : 'No templates in this queue.'}
            </p>
            {hasActiveFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setSourceFilter('all');
                }}
              >
                {vi ? 'Xóa bộ lọc' : 'Clear filters'}
              </Button>
            ) : statusFilter === 'pending' && activeCounts.all > 0 ? (
              <Button size="sm" variant="outline" onClick={() => setStatusFilter('all')}>
                {vi ? `Xem tất cả (${activeCounts.all})` : `View all (${activeCounts.all})`}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((tpl) => {
              const st = statusLabel(tpl.status);
              const key = `tpl:${tpl.id}`;
              const isBusy = busyId === key;
              const confirmingDelete = confirmDeleteKey === key;

              return (
                <div
                  key={tpl.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewTemplateId(tpl.id)}
                    className="flex aspect-[4/3] w-full items-center justify-center bg-[#FFF2E4] p-4 cursor-pointer"
                  >
                    <img
                      src={tpl.thumbnailDataUrl}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full rounded shadow-sm object-contain"
                    />
                  </button>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#6E5D55]">
                          {tpl.source === 'admin'
                            ? 'Admin'
                            : vi
                              ? 'Người dùng gửi'
                              : 'Community'}
                        </span>
                        <span className={`font-semibold ${st.cls}`}>{st.text}</span>
                      </div>
                      <h3 className="truncate text-sm font-semibold text-[#2B211E]">{tpl.name}</h3>
                      <p className="truncate text-xs text-[#6E5D55] tabular-nums">
                        {t.tools[tpl.category].short} · {tpl.canvasWidth}×{tpl.canvasHeight} ·{' '}
                        {tpl.authorName}
                        {tpl.createdAtMs ? ` · ${formatTime(tpl.createdAtMs, vi)}` : ''}
                      </p>
                      {tpl.rejectionReason && (
                        <p className="text-xs text-[#D92D32]">
                          {vi ? 'Lý do: ' : 'Reason: '}
                          {tpl.rejectionReason}
                        </p>
                      )}

                      {tpl.status === 'approved' ? (
                        <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#2B211E]">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tpl.trending}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleTemplatePatch(tpl.id, { trending: e.target.checked })
                              }
                              className="h-3.5 w-3.5 accent-[#D92D32]"
                            />
                            {vi ? 'Thịnh hành' : 'Trending'}
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tpl.featured}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleTemplatePatch(tpl.id, { featured: e.target.checked })
                              }
                              className="h-3.5 w-3.5 accent-[#D92D32]"
                            />
                            {vi ? 'Nổi bật' : 'Featured'}
                          </label>
                        </div>
                      ) : (
                        <p className="pt-1 text-[11px] text-[#7A685F]">
                          {vi ? 'Duyệt mẫu trước khi ghim lên trang chủ' : 'Approve to pin on home'}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F2E6D8] pt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          onNavigate({
                            page: 'editor',
                            tool: tpl.category,
                            templateId: tpl.id,
                          })
                        }
                        title={
                          vi
                            ? 'Mở trong trình chỉnh sửa để cập nhật hoặc tạo bản mới'
                            : 'Open in editor'
                        }
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {vi ? 'Mở sửa' : 'Edit'}
                      </Button>
                      {tpl.status !== 'approved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={isBusy}
                          onClick={() =>
                            void handleTemplatePatch(
                              tpl.id,
                              { status: 'approved', rejectionReason: '' },
                              vi ? 'Đã duyệt template lên web.' : 'Template approved.'
                            )
                          }
                          className="flex-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {vi ? 'Duyệt' : 'Approve'}
                        </Button>
                      )}
                      {tpl.status !== 'rejected' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => openRejectModal('templates', tpl.id, tpl.name)}
                          className="flex-1"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {tpl.status === 'approved'
                            ? vi
                              ? 'Ẩn'
                              : 'Hide'
                            : vi
                              ? 'Từ chối'
                              : 'Reject'}
                        </Button>
                      )}
                      <Button
                        size="iconSm"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmDeleteKey(null);
                          setEditTemplate({
                            id: tpl.id,
                            name: tpl.name,
                            nameEn: tpl.nameEn,
                            category: tpl.category,
                            source: tpl.source,
                            authorName: tpl.authorName,
                          });
                        }}
                        title={vi ? 'Sửa thông tin' : 'Edit info'}
                        aria-label={vi ? 'Sửa thông tin template' : 'Edit template info'}
                        className="text-[#6E5D55] hover:text-[#2B211E]"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {confirmingDelete ? (
                        <div className="flex w-full items-center gap-1.5 pt-1">
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isBusy}
                            onClick={() => void handleDeleteTemplate(tpl.id)}
                            className="flex-1"
                          >
                            {vi ? 'Xác nhận xóa' : 'Confirm delete'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDeleteKey(null)}
                          >
                            {vi ? 'Hủy' : 'Cancel'}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="iconSm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteKey(key)}
                          title={vi ? 'Xóa template' : 'Delete template'}
                          aria-label={vi ? 'Xóa template' : 'Delete template'}
                          className="text-[#6E5D55] hover:text-[#D92D32]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject reason modal */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => {
          if (!o && !rejecting) setRejectTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {vi
                ? `Từ chối / Ẩn "${rejectTarget?.label ?? ''}"`
                : `Reject "${rejectTarget?.label ?? ''}"`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmReject(e)} className="space-y-4 p-6">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#252525]">
                {vi ? 'Lý do (tùy chọn)' : 'Reason (optional)'}
              </label>
              <Input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                maxLength={REJECTION_REASON_MAX_LEN}
                placeholder={vi ? 'Ví dụ: Ảnh mờ, chưa phù hợp...' : 'e.g. Blurry or off-topic...'}
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={rejecting}
                onClick={() => setRejectTarget(null)}
              >
                {vi ? 'Hủy' : 'Cancel'}
              </Button>
              <Button type="submit" variant="danger" disabled={rejecting}>
                {rejecting && <Loader2 className="h-4 w-4 animate-spin" />}
                {vi ? 'Xác nhận' : 'Confirm'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit sticker metadata modal */}
      <Dialog
        open={Boolean(editSticker)}
        onOpenChange={(o) => {
          if (!o && !savingEdit) setEditSticker(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {vi ? 'Sửa thông tin sticker' : 'Edit sticker details'} ·{' '}
              <span className="font-mono text-sm text-[#9F1D25]">{editSticker?.code}</span>
            </DialogTitle>
          </DialogHeader>
          {editSticker && (
            <form onSubmit={(e) => void handleSaveEditSticker(e)} className="space-y-4 p-6">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên hiển thị *' : 'Display name *'}
                </label>
                <Input
                  value={editSticker.name}
                  onChange={(e) => setEditSticker({ ...editSticker, name: e.target.value })}
                  maxLength={STICKER_NAME_MAX_LEN}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tác giả' : 'Creator name'}
                </label>
                <Input
                  value={editSticker.authorName}
                  onChange={(e) => setEditSticker({ ...editSticker, authorName: e.target.value })}
                  maxLength={AUTHOR_NAME_MAX_LEN}
                  placeholder={vi ? 'Ẩn danh' : 'Anonymous'}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingEdit}
                  onClick={() => setEditSticker(null)}
                >
                  {vi ? 'Hủy' : 'Cancel'}
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  {vi ? 'Lưu thay đổi' : 'Save changes'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit template metadata modal */}
      <Dialog
        open={Boolean(editTemplate)}
        onOpenChange={(o) => {
          if (!o && !savingEdit) setEditTemplate(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{vi ? 'Sửa thông tin template' : 'Edit template details'}</DialogTitle>
          </DialogHeader>
          {editTemplate && (
            <form
              onSubmit={(e) => void handleSaveEditTemplate(e)}
              className="max-h-[75vh] space-y-4 overflow-y-auto p-6 editor-scroll"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tiếng Việt *' : 'Vietnamese name *'}
                </label>
                <Input
                  value={editTemplate.name}
                  onChange={(e) => setEditTemplate({ ...editTemplate, name: e.target.value })}
                  maxLength={TEMPLATE_NAME_MAX_LEN}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tiếng Anh' : 'English name'}
                </label>
                <Input
                  value={editTemplate.nameEn}
                  onChange={(e) => setEditTemplate({ ...editTemplate, nameEn: e.target.value })}
                  maxLength={TEMPLATE_NAME_MAX_LEN}
                  placeholder={editTemplate.name}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Danh mục' : 'Category'}
                  </label>
                  <select
                    value={editTemplate.category}
                    onChange={(e) =>
                      setEditTemplate({
                        ...editTemplate,
                        category: e.target.value as ToolCategory,
                      })
                    }
                    className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-3 text-sm text-[#252525] focus:border-[#D92D32] focus:outline-none"
                  >
                    {TOOL_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {t.tools[cat].short}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Nguồn hiển thị' : 'Source'}
                  </label>
                  <select
                    value={editTemplate.source}
                    onChange={(e) =>
                      setEditTemplate({
                        ...editTemplate,
                        source: e.target.value as 'community' | 'admin',
                      })
                    }
                    className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-3 text-sm text-[#252525] focus:border-[#D92D32] focus:outline-none"
                  >
                    <option value="admin">{vi ? 'Admin' : 'Admin'}</option>
                    <option value="community">{vi ? 'Người dùng gửi' : 'Community'}</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tác giả' : 'Creator name'}
                </label>
                <Input
                  value={editTemplate.authorName}
                  onChange={(e) =>
                    setEditTemplate({ ...editTemplate, authorName: e.target.value })
                  }
                  maxLength={AUTHOR_NAME_MAX_LEN}
                  placeholder={editTemplate.source === 'admin' ? 'Admin' : vi ? 'Ẩn danh' : 'Anonymous'}
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#EAE0D2] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingEdit}
                  onClick={() => setEditTemplate(null)}
                >
                  {vi ? 'Hủy' : 'Cancel'}
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  {vi ? 'Lưu thay đổi' : 'Save changes'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Enlarged sticker preview modal */}
      <Dialog
        open={Boolean(previewSticker)}
        onOpenChange={(o) => !o && setPreviewStickerCode(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {previewSticker?.name} ·{' '}
              <span className="font-mono text-sm text-[#9F1D25]">{previewSticker?.code}</span>
            </DialogTitle>
          </DialogHeader>
          {previewSticker && (() => {
            const st = statusLabel(previewSticker.status);
            const isBusy = busyId === `stk:${previewSticker.code}`;
            const key = `stk:${previewSticker.code}`;
            return (
              <div className="space-y-4 p-6">
                <div className="checkerboard-bg flex max-h-[52vh] items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2] p-4">
                  <img
                    src={previewSticker.imageDataUrl}
                    alt={previewSticker.name}
                    referrerPolicy="no-referrer"
                    className="max-h-[44vh] max-w-full object-contain"
                  />
                </div>
                <div className="text-center text-xs text-[#6E5D55] tabular-nums">
                  <span className={`font-semibold ${st.cls}`}>{st.text}</span> ·{' '}
                  {previewSticker.authorName} · {previewSticker.width} × {previewSticker.height} px
                  {previewSticker.createdAtMs
                    ? ` · ${formatTime(previewSticker.createdAtMs, vi)}`
                    : ''}
                </div>
                {previewSticker.rejectionReason && (
                  <p className="text-center text-xs text-[#D92D32]">
                    {vi ? 'Lý do: ' : 'Reason: '}
                    {previewSticker.rejectionReason}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#EAE0D2] pt-3">
                  {previewSticker.status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      onClick={() => void handleStickerStatus(previewSticker.code, 'approved')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {vi ? 'Duyệt' : 'Approve'}
                    </Button>
                  )}
                  {previewSticker.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        openRejectModal('stickers', previewSticker.code, previewSticker.code)
                      }
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {previewSticker.status === 'approved'
                        ? vi
                          ? 'Ẩn'
                          : 'Hide'
                        : vi
                          ? 'Từ chối'
                          : 'Reject'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() =>
                      setEditSticker({
                        code: previewSticker.code,
                        name: previewSticker.name,
                        authorName: previewSticker.authorName,
                      })
                    }
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {vi ? 'Sửa' : 'Edit'}
                  </Button>
                  {confirmDeleteKey === key ? (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={isBusy}
                      onClick={() => void handleDeleteSticker(previewSticker.code)}
                    >
                      {vi ? 'Xác nhận xóa' : 'Confirm delete'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteKey(key)}
                      className="text-[#D92D32]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {vi ? 'Xóa' : 'Delete'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Enlarged template preview modal */}
      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(o) => !o && setPreviewTemplateId(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{previewTemplate?.name}</DialogTitle>
          </DialogHeader>
          {previewTemplate && (() => {
            const st = statusLabel(previewTemplate.status);
            const isBusy = busyId === `tpl:${previewTemplate.id}`;
            const key = `tpl:${previewTemplate.id}`;
            return (
              <div className="space-y-4 p-6">
                <div className="flex max-h-[54vh] items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2] bg-[#FFF2E4] p-4">
                  <img
                    src={previewTemplate.thumbnailDataUrl}
                    alt={previewTemplate.name}
                    referrerPolicy="no-referrer"
                    className="max-h-[46vh] max-w-full rounded shadow-sm object-contain"
                  />
                </div>
                <div className="space-y-1 text-center text-xs text-[#6E5D55] tabular-nums">
                  <p>
                    <span className={`font-semibold ${st.cls}`}>{st.text}</span> ·{' '}
                    {t.tools[previewTemplate.category].short} · {previewTemplate.canvasWidth} ×{' '}
                    {previewTemplate.canvasHeight} px
                  </p>
                  <p>
                    {previewTemplate.source === 'admin'
                      ? 'Admin'
                      : vi
                        ? 'Người dùng gửi'
                        : 'Community'}{' '}
                    · {previewTemplate.authorName}
                    {previewTemplate.createdAtMs
                      ? ` · ${formatTime(previewTemplate.createdAtMs, vi)}`
                      : ''}
                  </p>
                  {previewTemplate.rejectionReason && (
                    <p className="text-[#D92D32]">
                      {vi ? 'Lý do: ' : 'Reason: '}
                      {previewTemplate.rejectionReason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#EAE0D2] pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPreviewTemplateId(null);
                      onNavigate({
                        page: 'editor',
                        tool: previewTemplate.category,
                        templateId: previewTemplate.id,
                      });
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {vi ? 'Mở sửa' : 'Open editor'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() =>
                      setEditTemplate({
                        id: previewTemplate.id,
                        name: previewTemplate.name,
                        nameEn: previewTemplate.nameEn,
                        category: previewTemplate.category,
                        source: previewTemplate.source,
                        authorName: previewTemplate.authorName,
                      })
                    }
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {vi ? 'Sửa thông tin' : 'Edit info'}
                  </Button>
                  {previewTemplate.status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      onClick={() =>
                        void handleTemplatePatch(
                          previewTemplate.id,
                          { status: 'approved', rejectionReason: '' },
                          vi ? 'Đã duyệt template lên web.' : 'Template approved.'
                        )
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {vi ? 'Duyệt' : 'Approve'}
                    </Button>
                  )}
                  {previewTemplate.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        openRejectModal('templates', previewTemplate.id, previewTemplate.name)
                      }
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {previewTemplate.status === 'approved'
                        ? vi
                          ? 'Ẩn'
                          : 'Hide'
                        : vi
                          ? 'Từ chối'
                          : 'Reject'}
                    </Button>
                  )}
                  {confirmDeleteKey === key ? (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={isBusy}
                      onClick={() => void handleDeleteTemplate(previewTemplate.id)}
                    >
                      {vi ? 'Xác nhận xóa' : 'Confirm delete'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteKey(key)}
                      className="text-[#D92D32]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {vi ? 'Xóa' : 'Delete'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Admin Sticker Studio modal (routes result straight to publish) */}
      <StickerStudioModal
        open={stickerStudioOpen}
        onOpenChange={(o) => {
          setStickerStudioOpen(o);
          if (!o) {
            setStudioInitialSrc(null);
            setStudioInitialName('');
          }
        }}
        initialImageUrl={studioInitialSrc}
        initialName={studioInitialName}
        onInsertSticker={handleStickerStudioDone}
        onPublishSticker={handleStickerStudioDone}
      />

      {/* Admin quick upload sticker modal */}
      <PublishStickerModal
        open={uploadModalOpen}
        onOpenChange={(o) => {
          setUploadModalOpen(o);
          if (!o) setFulfillingStickerReq(null);
        }}
        sticker={uploadDraft}
        onPublished={(code, status) => {
          if (fulfillingStickerReq && status === 'approved') {
            const target = fulfillingStickerReq;
            setFulfillingStickerReq(null);
            void handleUpdateAiRequest(
              target,
              { status: 'completed', resultStickerCode: code },
              vi
                ? `Đã tự động hoàn thành yêu cầu AI và gắn mã "${code}"!`
                : `Completed AI request with sticker "${code}"!`
            );
          }
          void loadAdminData();
        }}
      />
    </div>
  );
}
