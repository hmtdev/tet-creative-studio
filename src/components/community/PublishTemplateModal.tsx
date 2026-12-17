import { AlertCircle, CheckCircle2, Globe, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import {
  submitPublicTemplate,
  updatePublicTemplateAdmin,
  type ModerationStatus,
} from '../../core/firebase/communityService';
import { formatFirestoreError } from '../../core/firebase/errorMessages';
import { AUTHOR_NAME_MAX_LEN, TEMPLATE_NAME_MAX_LEN } from '../../core/firebase/sanitize';
import { TOOL_ORDER } from '../../data/i18n';
import type { ToolCategory } from '../../types';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

export interface ExistingCloudTemplateMeta {
  id: string;
  nameEn?: string;
  status?: ModerationStatus;
  featured?: boolean;
  trending?: boolean;
}

export interface SavedCloudTemplateResult {
  id: string;
  name: string;
  nameEn: string;
  category: ToolCategory;
  source: 'community' | 'admin';
  authorName: string;
  status: ModerationStatus;
  featured: boolean;
  trending: boolean;
  wasUpdated: boolean;
}

interface PublishTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCategory: ToolCategory;
  defaultName: string;
  defaultAuthorName?: string;
  defaultSource?: 'community' | 'admin';
  existingTemplate?: ExistingCloudTemplateMeta | null;
  canvasWidth: number;
  canvasHeight: number;
  thumbnailUrl: string | null;
  getFabricJson: () => Record<string, unknown> | null;
  onSaved?: (saved: SavedCloudTemplateResult) => void;
}

export function PublishTemplateModal({
  open,
  onOpenChange,
  defaultCategory,
  defaultName,
  defaultAuthorName,
  defaultSource,
  existingTemplate,
  canvasWidth,
  canvasHeight,
  thumbnailUrl,
  getFabricJson,
  onSaved,
}: PublishTemplateModalProps) {
  const { t, lang } = useI18n();
  const { isAdmin, refreshCommunity } = useCommunity();
  const { deviceProfile, setLastAuthorName, recordSubmittedTemplate } = useSessionAssets();
  const { notify } = useToast();
  const vi = lang === 'vi';

  const canUpdateExisting = Boolean(isAdmin && existingTemplate?.id);

  const [saveMode, setSaveMode] = useState<'update' | 'create'>('create');
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [category, setCategory] = useState<ToolCategory>(defaultCategory);
  const [authorName, setAuthorName] = useState('');
  const [source, setSource] = useState<'community' | 'admin'>('community');
  const [publishNow, setPublishNow] = useState(true);
  const [trending, setTrending] = useState(false);
  const [featured, setFeatured] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneResult, setDoneResult] = useState<{
    status: ModerationStatus;
    wasUpdated: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const isUpdating = Boolean(isAdmin && existingTemplate?.id);
    setSaveMode(isUpdating ? 'update' : 'create');
    setName(
      defaultName.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || (vi ? 'Mẫu Tết mới' : 'New Tet template')
    );
    setNameEn(isUpdating ? (existingTemplate?.nameEn ?? '') : '');
    setCategory(defaultCategory);
    setAuthorName(
      defaultAuthorName !== undefined
        ? defaultAuthorName
        : isAdmin
          ? 'Admin'
          : deviceProfile.lastAuthorName || ''
    );
    setSource(isAdmin ? (defaultSource ?? 'admin') : 'community');
    setPublishNow(isAdmin ? (isUpdating ? existingTemplate?.status !== 'pending' : true) : false);
    setTrending(isUpdating ? Boolean(existingTemplate?.trending) : false);
    setFeatured(isUpdating ? Boolean(existingTemplate?.featured) : false);
    setErrorMsg(null);
    setDoneResult(null);
  }, [
    open,
    defaultName,
    defaultCategory,
    defaultAuthorName,
    defaultSource,
    existingTemplate?.id,
    existingTemplate?.nameEn,
    existingTemplate?.status,
    existingTemplate?.trending,
    existingTemplate?.featured,
    isAdmin,
    vi,
  ]);

  const isUpdateMode = canUpdateExisting && saveMode === 'update' && Boolean(existingTemplate?.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const fabricJson = getFabricJson();
    if (!fabricJson || !thumbnailUrl) {
      setErrorMsg(
        vi
          ? 'Không thể đọc dữ liệu khung vẽ hiện tại. Vui lòng thử lại.'
          : 'Could not read the current canvas. Please try again.'
      );
      return;
    }

    const cleanName = name.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || (vi ? 'Mẫu Tết mới' : 'New Tet template');
    const cleanNameEn = nameEn.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || cleanName;
    const finalSource: 'community' | 'admin' = isAdmin ? source : 'community';
    const cleanAuthor =
      authorName.trim().slice(0, AUTHOR_NAME_MAX_LEN) ||
      (isAdmin && finalSource === 'admin' ? 'Admin' : 'Ẩn danh');
    const finalStatus: ModerationStatus = isAdmin && publishNow ? 'approved' : 'pending';
    const finalTrending = finalStatus === 'approved' && trending;
    const finalFeatured = finalStatus === 'approved' && featured;

    setSubmitting(true);
    try {
      if (isUpdateMode && existingTemplate?.id) {
        await updatePublicTemplateAdmin(existingTemplate.id, {
          name: cleanName,
          nameEn: cleanNameEn,
          category,
          canvasWidth,
          canvasHeight,
          thumbnailSrc: thumbnailUrl,
          fabricJson,
          authorName: cleanAuthor,
          source: finalSource,
          status: finalStatus,
          trending: finalTrending,
          featured: finalFeatured,
          ...(finalStatus === 'approved' || finalStatus === 'pending' ? { rejectionReason: '' } : {}),
        });

        setDoneResult({ status: finalStatus, wasUpdated: true });
        void refreshCommunity();
        notify(
          finalStatus === 'approved'
            ? vi
              ? 'Đã cập nhật mẫu và hiển thị trên thư viện!'
              : 'Template updated and published!'
            : vi
              ? 'Đã cập nhật mẫu (trạng thái chờ duyệt).'
              : 'Template updated (pending review).',
          'success'
        );
        onSaved?.({
          id: existingTemplate.id,
          name: cleanName,
          nameEn: cleanNameEn,
          category,
          source: finalSource,
          authorName: cleanAuthor,
          status: finalStatus,
          featured: finalFeatured,
          trending: finalTrending,
          wasUpdated: true,
        });
      } else {
        const res = await submitPublicTemplate({
          name: cleanName,
          nameEn: cleanNameEn,
          category,
          canvasWidth,
          canvasHeight,
          thumbnailSrc: thumbnailUrl,
          fabricJson,
          authorName: cleanAuthor,
          source: finalSource,
          publishImmediately: isAdmin && publishNow,
          trending: finalTrending,
          featured: finalFeatured,
        });
        if (!isAdmin && authorName.trim()) {
          setLastAuthorName(authorName.trim());
        }
        recordSubmittedTemplate({ id: res.id, name: cleanName, status: res.status });
        setDoneResult({ status: res.status, wasUpdated: false });
        if (res.status === 'approved') {
          void refreshCommunity();
          notify(
            vi ? 'Đã lưu và đăng mẫu mới lên thư viện!' : 'Template saved and published!',
            'success'
          );
        } else {
          notify(
            vi ? 'Đã gửi mẫu thiết kế chờ Admin duyệt.' : 'Template submitted for admin review.',
            'success'
          );
        }
        onSaved?.({
          id: res.id,
          name: cleanName,
          nameEn: cleanNameEn,
          category,
          source: finalSource,
          authorName: cleanAuthor,
          status: res.status,
          featured: finalFeatured,
          trending: finalTrending,
          wasUpdated: false,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TEMPLATE_TOO_MANY_OBJECTS') {
        setErrorMsg(
          vi
            ? 'Mẫu có quá nhiều đối tượng (tối đa 120 lớp). Hãy xóa bớt rồi thử lại.'
            : 'Template has too many layers (max 120). Remove some objects and retry.'
        );
      } else if (msg === 'TEMPLATE_TOO_LARGE' || msg === 'THUMBNAIL_TOO_LARGE') {
        setErrorMsg(
          vi
            ? 'Dung lượng mẫu vượt quá giới hạn (~780 KB). Hãy giảm bớt ảnh tải lên có độ phân giải lớn.'
            : 'Template exceeds the storage limit (~780 KB). Reduce large uploaded photos and retry.'
        );
      } else {
        setErrorMsg(
          formatFirestoreError(
            err,
            vi
              ? 'Không thể lưu mẫu lúc này. Vui lòng thử lại sau.'
              : 'Could not save template right now. Please try again.',
            vi
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isAdmin
              ? isUpdateMode
                ? vi
                  ? 'Cập nhật Template đang mở'
                  : 'Update open Template'
                : vi
                  ? 'Lưu thiết kế thành Template'
                  : 'Save design as Template'
              : vi
                ? 'Chia sẻ mẫu thiết kế lên web'
                : 'Submit template to gallery'}
          </DialogTitle>
          <DialogDescription>
            {isAdmin
              ? isUpdateMode
                ? vi
                  ? 'Ghi đè trực tiếp bố cục và thông tin vào mẫu hiện tại mà không tạo bản trùng.'
                  : 'Overwrite the existing template layout and metadata without creating a duplicate.'
                : vi
                  ? 'Lưu trực tiếp bố cục hiện tại (giữ nguyên từng lớp có thể sửa) vào kho mẫu công khai.'
                  : 'Save the current editable multi-layer layout directly into the public template library.'
              : vi
                ? 'Đóng góp mẫu của bạn để mọi người cùng chỉnh sửa. Mẫu chỉ hiển thị sau khi Admin phê duyệt.'
                : 'Share your editable layout with the community. It will appear publicly once approved by Admin.'}
          </DialogDescription>
        </DialogHeader>

        {doneResult ? (
          <div className="space-y-4 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-cute text-lg font-bold text-[#252525]">
                {doneResult.status === 'approved'
                  ? doneResult.wasUpdated
                    ? vi
                      ? 'Đã cập nhật mẫu trên thư viện!'
                      : 'Template updated live!'
                    : vi
                      ? 'Mẫu đã xuất hiện trên thư viện!'
                      : 'Template is now live!'
                  : doneResult.wasUpdated
                    ? vi
                      ? 'Đã lưu thay đổi — đang chờ duyệt'
                      : 'Changes saved — pending review'
                    : vi
                      ? 'Đã gửi mẫu — đang chờ Admin duyệt'
                      : 'Submitted — pending review'}
              </h3>
              <p className="text-xs leading-relaxed text-[#665E57]">
                {doneResult.status === 'approved'
                  ? vi
                    ? 'Mọi người có thể mở và chỉnh sửa từng lớp của mẫu này trong Thư viện mẫu.'
                    : 'Visitors can now open and customize every layer in the template gallery.'
                  : vi
                    ? 'Bạn có thể duyệt hoặc chỉnh sửa tiếp mẫu này bất cứ lúc nào trong trang Quản trị.'
                    : 'This template is queued in the Admin moderation dashboard.'}
              </p>
            </div>
            <div className="flex justify-center pt-2">
              <Button onClick={() => onOpenChange(false)}>{vi ? 'Đóng' : 'Close'}</Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="max-h-[78vh] space-y-4 overflow-y-auto p-6 editor-scroll"
          >
            {canUpdateExisting && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setSaveMode('update')}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      saveMode === 'update'
                        ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    {vi ? 'Cập nhật mẫu đang mở' : 'Update current'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaveMode('create')}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      saveMode === 'create'
                        ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    {vi ? 'Lưu thành mẫu mới' : 'Save as new copy'}
                  </button>
                </div>
                {saveMode === 'update' &&
                  (existingTemplate?.status === 'pending' ||
                    existingTemplate?.status === 'rejected') && (
                    <p className="text-[11px] font-medium text-amber-700">
                      {existingTemplate.status === 'pending'
                        ? vi
                          ? 'Mẫu này hiện đang chờ duyệt. Tích chọn bên dưới nếu muốn duyệt ngay khi lưu.'
                          : 'This template is currently pending review. Check below to approve on save.'
                        : vi
                          ? 'Mẫu này hiện đang bị ẩn/từ chối. Lưu với tùy chọn bên dưới sẽ đưa mẫu lên lại hoặc về chờ duyệt.'
                          : 'This template is currently rejected/hidden. Saving will restore it based on the option below.'}
                    </p>
                  )}
              </div>
            )}

            <div className="flex items-center gap-4 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAE0D2] bg-white p-1">
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt={name || 'Template preview'}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full rounded object-contain"
                  />
                ) : null}
              </div>
              <div className="min-w-0 text-xs text-[#665E57]">
                <p className="truncate font-semibold text-[#252525]">{name}</p>
                <p className="mt-1 tabular-nums">
                  {t.tools[category].short} · {canvasWidth} × {canvasHeight} px
                </p>
                <p className="mt-1 text-[11px]">
                  {vi
                    ? 'Lưu ý: Không đính kèm ảnh QR ngân hàng hoặc thông tin cá nhân nhạy cảm.'
                    : 'Note: Avoid embedding personal bank QR codes or private info.'}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#252525]">
                {vi ? 'Tên mẫu (Tiếng Việt) *' : 'Template name *'}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={TEMPLATE_NAME_MAX_LEN}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Danh mục *' : 'Category *'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ToolCategory)}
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
                  {vi ? 'Tên tiếng Anh (tùy chọn)' : 'English name (optional)'}
                </label>
                <Input
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  maxLength={TEMPLATE_NAME_MAX_LEN}
                  placeholder={name}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tác giả (tùy chọn)' : 'Creator name (optional)'}
                </label>
                <Input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  maxLength={AUTHOR_NAME_MAX_LEN}
                  placeholder={isAdmin ? 'Admin' : vi ? 'Ẩn danh' : 'Anonymous'}
                />
              </div>
              {isAdmin && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Nguồn hiển thị' : 'Attribution source'}
                  </label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value as 'community' | 'admin')}
                    className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-3 text-sm text-[#252525] focus:border-[#D92D32] focus:outline-none"
                  >
                    <option value="admin">
                      {vi ? 'Mẫu chính thức (Admin)' : 'Official (Admin)'}
                    </option>
                    <option value="community">{vi ? 'Mẫu từ người dùng' : 'Community'}</option>
                  </select>
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="space-y-2 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3 text-xs text-[#252525]">
                <label className="flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishNow}
                    onChange={(e) => setPublishNow(e.target.checked)}
                    className="h-4 w-4 accent-[#D92D32]"
                  />
                  {vi ? 'Duyệt và đăng ngay lên web' : 'Approve and publish immediately'}
                </label>
                {publishNow && (
                  <div className="flex flex-wrap gap-4 pl-6 pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trending}
                        onChange={(e) => setTrending(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#D92D32]"
                      />
                      {vi ? 'Ghim mục Thịnh hành' : 'Pin to Trending'}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#D92D32]"
                      />
                      {vi ? 'Ghim mục Nổi bật' : 'Pin to Featured'}
                    </label>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-[#D92D32]/30 bg-[#D92D32]/5 p-3 text-xs text-[#9F1D25]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#EAE0D2] pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {vi ? 'Hủy' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
                {submitting
                  ? vi
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : isUpdateMode
                    ? isAdmin && publishNow
                      ? vi
                        ? 'Cập nhật & đăng'
                        : 'Update & publish'
                      : vi
                        ? 'Lưu bản cập nhật'
                        : 'Save update'
                    : isAdmin && publishNow
                      ? vi
                        ? 'Lưu & đăng mẫu'
                        : 'Save & publish'
                      : vi
                        ? 'Gửi chờ duyệt'
                        : 'Submit for review'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
