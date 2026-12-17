import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import {
  lookupStickerCode,
  submitPublicSticker,
  type ModerationStatus,
} from '../../core/firebase/communityService';
import { formatFirestoreError } from '../../core/firebase/errorMessages';
import {
  AUTHOR_NAME_MAX_LEN,
  isValidStickerCode,
  normalizeStickerCode,
  STICKER_CODE_MAX_LEN,
  STICKER_NAME_MAX_LEN,
  suggestStickerCode,
} from '../../core/firebase/sanitize';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

export interface StickerDraftForPublish {
  name: string;
  imageSrc: string;
  hasTransparentBg: boolean;
  suggestedCode?: string;
  authorName?: string;
}

interface PublishStickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sticker: StickerDraftForPublish | null;
  onPublished?: (code: string, status: ModerationStatus) => void;
}

type CodeCheckState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'available'; code: string }
  | { kind: 'taken'; code: string; status: ModerationStatus }
  | { kind: 'error'; message: string };

export function PublishStickerModal({
  open,
  onOpenChange,
  sticker,
  onPublished,
}: PublishStickerModalProps) {
  const { lang } = useI18n();
  const { isAdmin, refreshCommunity } = useCommunity();
  const { deviceProfile, setLastAuthorName, recordSubmittedSticker } = useSessionAssets();
  const { notify } = useToast();
  const vi = lang === 'vi';

  const [rawCode, setRawCode] = useState('');
  const [name, setName] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [checkState, setCheckState] = useState<CodeCheckState>({ kind: 'idle' });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [doneResult, setDoneResult] = useState<{ code: string; status: ModerationStatus } | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !sticker) return;
    const initialName = sticker.name.trim().slice(0, STICKER_NAME_MAX_LEN) || 'Sticker Tết';
    setName(initialName);
    setRawCode(
      sticker.suggestedCode && isValidStickerCode(normalizeStickerCode(sticker.suggestedCode))
        ? normalizeStickerCode(sticker.suggestedCode)
        : suggestStickerCode(initialName)
    );
    setAuthorName(
      sticker.authorName !== undefined
        ? sticker.authorName
        : isAdmin
          ? 'Admin'
          : deviceProfile.lastAuthorName || ''
    );
    setPublishNow(isAdmin);
    setCheckState({ kind: 'idle' });
    setSubmitError(null);
    setDoneResult(null);
    setCopied(false);
  }, [open, sticker, isAdmin]);

  const normalized = normalizeStickerCode(rawCode);
  const formatOk = isValidStickerCode(normalized);

  const handleCheckCode = async () => {
    setSubmitError(null);
    if (!formatOk) {
      setCheckState({ kind: 'invalid' });
      return;
    }
    setRawCode(normalized);
    setCheckState({ kind: 'checking' });
    try {
      const res = await lookupStickerCode(normalized);
      if (!res.valid) {
        setCheckState({ kind: 'invalid' });
      } else if (res.exists) {
        setCheckState({ kind: 'taken', code: res.code, status: res.status ?? 'pending' });
      } else {
        setCheckState({ kind: 'available', code: res.code });
      }
    } catch (err) {
      setCheckState({
        kind: 'error',
        message: formatFirestoreError(
          err,
          vi
            ? 'Không thể kiểm tra mã lúc này. Vui lòng thử lại.'
            : 'Could not check code right now. Please try again.',
          vi
        ),
      });
    }
  };

  const handleSuggest = () => {
    setRawCode(suggestStickerCode(name || sticker?.name || 'tet'));
    setCheckState({ kind: 'idle' });
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sticker) return;
    setSubmitError(null);

    if (!formatOk) {
      setCheckState({ kind: 'invalid' });
      setSubmitError(
        vi
          ? 'Mã sticker cần dạng chữ thường không dấu, số và có dấu gạch ngang (ví dụ: name-1111, dài 4–40 ký tự).'
          : 'Code must use lowercase letters, numbers, and a hyphen (e.g. name-1111, 4–40 chars).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPublicSticker({
        rawCode: normalized,
        name: name.trim() || sticker.name,
        imageSrc: sticker.imageSrc,
        hasTransparentBg: sticker.hasTransparentBg,
        authorName: authorName.trim() || (isAdmin ? 'Admin' : 'Ẩn danh'),
        publishImmediately: isAdmin && publishNow,
      });
      if (!isAdmin && authorName.trim()) {
        setLastAuthorName(authorName.trim());
      }
      recordSubmittedSticker({
        code: res.code,
        name: name.trim() || sticker.name,
        status: res.status,
      });
      setDoneResult(res);
      if (res.status === 'approved') {
        void refreshCommunity();
        notify(
          vi ? `Đã đăng sticker "${res.code}" lên web!` : `Published sticker "${res.code}"!`,
          'success'
        );
      } else {
        notify(
          vi
            ? `Đã gửi sticker "${res.code}" chờ Admin duyệt.`
            : `Submitted sticker "${res.code}" for admin review.`,
          'success'
        );
      }
      onPublished?.(res.code, res.status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DUPLICATE_CODE') {
        setCheckState({ kind: 'taken', code: normalized, status: 'pending' });
        setSubmitError(
          vi
            ? `Mã "${normalized}" đã tồn tại. Vui lòng đổi mã khác.`
            : `Code "${normalized}" is already taken. Please pick another.`
        );
      } else if (msg === 'INVALID_CODE') {
        setCheckState({ kind: 'invalid' });
        setSubmitError(
          vi
            ? 'Mã sticker chưa đúng định dạng (ví dụ: name-1111).'
            : 'Invalid sticker code format (e.g. name-1111).'
        );
      } else if (msg === 'STICKER_TOO_LARGE') {
        setSubmitError(
          vi
            ? 'Ảnh sticker quá nặng sau khi nén. Hãy cắt gọn hơn rồi thử lại.'
            : 'Sticker image is still too large after compression. Try cropping tighter.'
        );
      } else {
        setSubmitError(
          formatFirestoreError(
            err,
            vi
              ? 'Không thể gửi sticker lúc này. Vui lòng thử lại sau.'
              : 'Could not submit sticker right now. Please try again.',
            vi
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isAdmin
              ? vi
                ? 'Đăng sticker lên web'
                : 'Publish sticker'
              : vi
                ? 'Gửi sticker lên thư viện công khai'
                : 'Submit public sticker'}
          </DialogTitle>
          <DialogDescription>
            {isAdmin
              ? vi
                  ? 'Bạn đang đăng nhập Admin. Sticker mới sẽ được kiểm tra trùng mã và có thể đăng ngay.'
                  : 'Signed in as Admin. The code is checked for uniqueness and can be published immediately.'
              : vi
                  ? 'Đặt một mã sticker duy nhất (ví dụ: name-1111). Sau khi Admin duyệt, mọi người sẽ tìm và dùng được trên web.'
                  : 'Choose a unique sticker code (e.g. name-1111). Once approved by Admin, anyone can search and use it.'}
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
                  ? vi
                    ? 'Đã đăng lên web thành công!'
                    : 'Published live!'
                  : vi
                    ? 'Đã gửi thành công — đang chờ duyệt'
                    : 'Submitted — awaiting review'}
              </h3>
              <p className="text-xs leading-relaxed text-[#665E57]">
                {doneResult.status === 'approved'
                  ? vi
                    ? 'Mọi người đã có thể tìm và chèn sticker này trong mục Sticker cộng đồng.'
                    : 'Everyone can now find and insert this sticker from Community Stickers.'
                  : vi
                    ? 'Lưu lại mã bên dưới để tra cứu trạng thái duyệt trong tab Sticker của trình chỉnh sửa.'
                    : 'Keep the code below to check review status anytime in the editor Stickers tab.'}
              </p>
            </div>
            <div className="mx-auto flex max-w-xs items-center justify-between gap-2 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] px-4 py-2.5">
              <span className="font-mono text-sm font-bold text-[#9F1D25]">{doneResult.code}</span>
              <button
                type="button"
                onClick={() => void handleCopyCode(doneResult.code)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#252525] hover:bg-white cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? (vi ? 'Đã chép' : 'Copied') : vi ? 'Chép mã' : 'Copy'}
              </button>
            </div>
            <div className="flex justify-center pt-2">
              <Button onClick={() => onOpenChange(false)}>
                {vi ? 'Hoàn tất' : 'Done'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="max-h-[78vh] space-y-4 overflow-y-auto p-6 editor-scroll">
            {sticker && (
              <div className="flex items-center gap-4 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3">
                <div className="checkerboard-bg flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAE0D2] p-1">
                  <img
                    src={sticker.imageSrc}
                    alt={name || sticker.name}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 text-xs text-[#665E57]">
                  <p className="truncate font-semibold text-[#252525]">{name || sticker.name}</p>
                  <p className="mt-1">
                    {sticker.hasTransparentBg
                      ? vi
                        ? 'PNG nền trong suốt · Tự động tối ưu dung lượng khi tải lên'
                        : 'Transparent cutout · Automatically optimized on upload'
                      : vi
                        ? 'Ảnh nguyên khung · Tự động tối ưu dung lượng khi tải lên'
                        : 'Full image · Automatically optimized on upload'}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Mã sticker duy nhất *' : 'Unique sticker code *'}
                </label>
                <button
                  type="button"
                  onClick={handleSuggest}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9F1D25] hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  {vi ? 'Tạo mã gợi ý' : 'Suggest code'}
                </button>
              </div>
              <div className="flex gap-2">
                <Input
                  value={rawCode}
                  onChange={(e) => {
                    setRawCode(e.target.value);
                    setCheckState({ kind: 'idle' });
                    setSubmitError(null);
                  }}
                  onBlur={() => {
                    if (rawCode.trim()) setRawCode(normalizeStickerCode(rawCode));
                  }}
                  maxLength={STICKER_CODE_MAX_LEN}
                  placeholder="name-1111"
                  className="font-mono text-sm"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={checkState.kind === 'checking' || !rawCode.trim()}
                  onClick={() => void handleCheckCode()}
                >
                  {checkState.kind === 'checking' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  {vi ? 'Kiểm tra' : 'Check'}
                </Button>
              </div>
              <p className="text-[11px] text-[#665E57]">
                {vi
                  ? 'Dùng chữ thường không dấu, số và ít nhất 1 dấu gạch ngang (vd: meo-1111, banhchung-2027).'
                  : 'Lowercase letters, digits, and at least one hyphen (e.g. meo-1111, tet-2027).'}
              </p>

              {checkState.kind === 'available' && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {vi
                    ? `Mã "${checkState.code}" hợp lệ và chưa có ai dùng.`
                    : `Code "${checkState.code}" is available.`}
                </p>
              )}
              {checkState.kind === 'taken' && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D92D32]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {vi
                    ? `Mã "${checkState.code}" đã tồn tại (${
                        checkState.status === 'approved'
                          ? 'đã duyệt'
                          : checkState.status === 'rejected'
                            ? 'đã từ chối'
                            : 'đang chờ duyệt'
                      }). Hãy chọn mã khác.`
                    : `Code "${checkState.code}" is already taken (${checkState.status}). Pick another.`}
                </p>
              )}
              {checkState.kind === 'invalid' && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D92D32]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {vi
                    ? 'Mã chưa đúng định dạng (vd: name-1111, dài 4–40 ký tự).'
                    : 'Invalid format (e.g. name-1111, 4–40 chars).'}
                </p>
              )}
              {checkState.kind === 'error' && (
                <p className="text-xs font-medium text-[#D92D32]">{checkState.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên hiển thị *' : 'Display name *'}
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={STICKER_NAME_MAX_LEN}
                  placeholder={vi ? 'Mèo xin lì xì' : 'Cute cat'}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Tên tác giả (tùy chọn)' : 'Creator name (optional)'}
                </label>
                <Input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  maxLength={AUTHOR_NAME_MAX_LEN}
                  placeholder={vi ? 'Ẩn danh' : 'Anonymous'}
                />
              </div>
            </div>

            {isAdmin && (
              <label className="flex items-center gap-2 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] px-3 py-2.5 text-xs font-medium text-[#252525] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                  className="h-4 w-4 accent-[#D92D32]"
                />
                {vi
                  ? 'Duyệt và hiển thị ngay lên web (quyền Admin)'
                  : 'Approve and publish immediately (Admin)'}
              </label>
            )}

            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-[#D92D32]/30 bg-[#D92D32]/5 p-3 text-xs text-[#9F1D25]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#EAE0D2] pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {vi ? 'Hủy' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                disabled={submitting || checkState.kind === 'checking' || !sticker}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
                {submitting
                  ? vi
                    ? 'Đang tải lên...'
                    : 'Uploading...'
                  : isAdmin && publishNow
                    ? vi
                      ? 'Đăng ngay lên web'
                      : 'Publish now'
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
