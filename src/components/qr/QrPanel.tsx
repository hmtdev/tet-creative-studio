import { AlertCircle, CheckCircle2, Crop, QrCode, ScanLine, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { fileToDataUrl, type PixelCropRect } from '../../core/image-processing/imageUtils';
import { formatQrInput, validateQrDataUrl } from '../../core/qr-generator/qrService';
import type { QrMeta } from '../../types';
import { Button } from '../ui/button';
import { Input, Textarea } from '../ui/input';
import { Slider } from '../ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { QrCropModal } from './QrCropModal';

interface QrPanelProps {
  currentQrMeta: QrMeta | null;
  onApplyQr: (meta: QrMeta) => Promise<void>;
}

export function QrPanel({ currentQrMeta, onApplyQr }: QrPanelProps) {
  const { t, lang } = useI18n();
  const { qrBorderColors } = useCommunity();
  const { notify } = useToast();
  const q = t.editor.qrPanel;
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'generated' | 'uploaded'>('generated');
  const [inputType, setInputType] = useState<'url' | 'facebook' | 'zalo' | 'payment' | 'text'>('url');
  const [value, setValue] = useState('https://tetcreativestudio.app/lixi');
  const [uploadedSrc, setUploadedSrc] = useState<string | null>(null);
  const [rawUploadedSrc, setRawUploadedSrc] = useState<string | null>(null);
  const [lastCropRect, setLastCropRect] = useState<PixelCropRect | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropStageSrc, setCropStageSrc] = useState<string | null>(null);
  const [cropInitialRect, setCropInitialRect] = useState<PixelCropRect | null>(null);
  const [showWhiteBg, setShowWhiteBg] = useState(true);
  const [borderWidth, setBorderWidth] = useState(8);
  const [borderColor, setBorderColor] = useState('#E7B84B');
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState<{ state: 'idle' | 'ok' | 'fail'; data?: string }>({ state: 'idle' });
  const uploadedSrcRef = useRef<string | null>(null);
  uploadedSrcRef.current = uploadedSrc;

  useEffect(() => {
    if (!currentQrMeta) return;
    setMode(currentQrMeta.mode);
    if (currentQrMeta.value) setValue(currentQrMeta.value);
    if (currentQrMeta.originalImageSrc && currentQrMeta.originalImageSrc !== uploadedSrcRef.current) {
      setUploadedSrc(currentQrMeta.originalImageSrc);
      setRawUploadedSrc(currentQrMeta.originalImageSrc);
      setLastCropRect(null);
      setValidation(
        currentQrMeta.value ? { state: 'ok', data: currentQrMeta.value } : { state: 'idle' }
      );
    }
    setShowWhiteBg(currentQrMeta.showWhiteBg);
    setBorderWidth(currentQrMeta.borderWidth);
    setBorderColor(currentQrMeta.borderColor);
  }, [currentQrMeta]);

  const handleApplyGenerated = async () => {
    const formatted = formatQrInput(inputType, value);
    if (!formatted) {
      notify(q.placeholder, 'error');
      return;
    }
    setBusy(true);
    try {
      await onApplyQr({
        mode: 'generated',
        value: formatted,
        showWhiteBg,
        borderColor,
        borderWidth,
        borderRadius: 24,
        fgColor: '#111111',
        bgColor: '#FFFFFF',
      });
      setValidation({ state: 'ok', data: formatted });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tạo QR.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      notify(q.crop.fileTooLarge, 'error');
      return;
    }
    try {
      // Preserve original uploaded image verbatim so the user can crop full screenshots sharply
      const res = await fileToDataUrl(file, { preserveOriginal: true });
      setCropStageSrc(res.dataUrl);
      setCropInitialRect(null);
      setCropOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi đọc ảnh QR.', 'error');
    }
  };

  const handleOpenRecrop = () => {
    const source = rawUploadedSrc ?? uploadedSrc;
    if (!source) return;
    setCropStageSrc(source);
    setCropInitialRect(rawUploadedSrc ? lastCropRect : null);
    setCropOpen(true);
  };

  const handleConfirmCrop = (result: {
    dataUrl: string;
    rect: PixelCropRect;
    validation: { state: 'idle' | 'ok' | 'fail'; data?: string };
  }) => {
    if (cropStageSrc) {
      setRawUploadedSrc(cropStageSrc);
    }
    setUploadedSrc(result.dataUrl);
    setLastCropRect(result.rect);
    setValidation(result.validation);
  };

  const handleUseOriginal = async (source: string) => {
    setRawUploadedSrc(source);
    setUploadedSrc(source);
    setLastCropRect(null);
    setValidation({ state: 'idle' });
    const check = await validateQrDataUrl(source, { addQuietZone: showWhiteBg });
    setValidation(check.valid ? { state: 'ok', data: check.data } : { state: 'fail' });
  };

  const handleCropOpenChange = useCallback((open: boolean) => {
    setCropOpen(open);
    if (!open) {
      setCropStageSrc(null);
      setCropInitialRect(null);
    }
  }, []);

  const handleApplyUploaded = async () => {
    if (!uploadedSrc) return;
    setBusy(true);
    try {
      await onApplyQr({
        mode: 'uploaded',
        value: validation.data ?? '',
        originalImageSrc: uploadedSrc,
        showWhiteBg,
        borderColor,
        borderWidth,
        borderRadius: 24,
        fgColor: '#111111',
        bgColor: '#FFFFFF',
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi chèn ảnh QR.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevalidate = async () => {
    if (!uploadedSrc) return;
    const check = await validateQrDataUrl(uploadedSrc, { addQuietZone: showWhiteBg });
    setValidation(check.valid ? { state: 'ok', data: check.data } : { state: 'fail' });
  };

  return (
    <div className="space-y-4">
      <Tabs value={mode} onValueChange={(v) => setMode(v as 'generated' | 'uploaded')}>
        <TabsList>
          <TabsTrigger value="generated">{q.modeGenerate}</TabsTrigger>
          <TabsTrigger value="uploaded">{q.modeUpload}</TabsTrigger>
        </TabsList>

        <TabsContent value="generated" className="mt-3 space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#665E57]">{q.inputType}</label>
            <select
              value={inputType}
              onChange={(e) => setInputType(e.target.value as typeof inputType)}
              className="h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-sm text-[#252525]"
            >
              <option value="url">{q.types.url}</option>
              <option value="facebook">{q.types.facebook}</option>
              <option value="zalo">{q.types.zalo}</option>
              <option value="payment">{q.types.payment}</option>
              <option value="text">{q.types.text}</option>
            </select>
          </div>

          <div className="space-y-1">
            {inputType === 'text' ? (
              <Textarea
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={q.placeholder}
                rows={3}
              />
            ) : (
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={q.placeholder}
              />
            )}
          </div>

          <Button className="w-full" disabled={busy} onClick={handleApplyGenerated}>
            <QrCode className="h-4 w-4" />
            {q.addOrUpdate}
          </Button>
        </TabsContent>

        <TabsContent value="uploaded" className="mt-3 space-y-3">
          <p className="text-xs leading-relaxed text-[#665E57]">{q.uploadHint}</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleUploadQr}
          />
          <Button variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" />
            {q.uploadBtn}
          </Button>

          {uploadedSrc && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-center rounded-xl border border-[#EAE0D2] bg-white p-3">
                <img
                  src={uploadedSrc}
                  alt="Uploaded QR"
                  referrerPolicy="no-referrer"
                  className="max-h-40 w-auto object-contain"
                />
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={handleOpenRecrop}>
                  <Crop className="h-3.5 w-3.5" />
                  {q.recropBtn}
                </Button>
                <Button size="sm" variant="secondary" className="flex-1" onClick={handleRevalidate}>
                  <ScanLine className="h-3.5 w-3.5" />
                  {q.validateBtn}
                </Button>
              </div>
              <Button className="w-full" variant="primary" disabled={busy} onClick={handleApplyUploaded}>
                {q.addOrUpdate}
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {validation.state === 'ok' && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
          <div className="flex items-start gap-1.5">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <div className="min-w-0">
              <p className="font-medium">{q.validOk}</p>
              <p className="mt-0.5 truncate text-[11px] text-emerald-800">{validation.data}</p>
            </div>
          </div>
        </div>
      )}

      {validation.state === 'fail' && (
        <div className="rounded-lg border border-[#D92D32]/30 bg-[#D92D32]/5 p-2.5 text-xs text-[#9F1D25]">
          <div className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D92D32]" />
            <p className="leading-snug">{q.validFail}</p>
          </div>
        </div>
      )}

      {/* Frame options */}
      <div className="space-y-3 border-t border-[#EAE0D2] pt-3">
        <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
          <input
            type="checkbox"
            checked={showWhiteBg}
            onChange={(e) => {
              const next = e.target.checked;
              setShowWhiteBg(next);
              if (currentQrMeta) {
                void onApplyQr({ ...currentQrMeta, showWhiteBg: next, borderWidth, borderColor });
              }
            }}
            className="h-4 w-4 accent-[#D92D32]"
          />
          {q.whiteBg}
        </label>

        <div className="space-y-1">
          <div className="flex justify-between text-xs text-[#665E57]">
            <span>{q.borderWidth}</span>
            <span className="tabular-nums">{borderWidth} px</span>
          </div>
          <Slider
            value={[borderWidth]}
            min={0}
            max={20}
            step={2}
            onValueChange={([v]) => setBorderWidth(v)}
            onValueCommit={([v]) => {
              if (currentQrMeta) {
                void onApplyQr({ ...currentQrMeta, showWhiteBg, borderWidth: v, borderColor });
              }
            }}
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs text-[#665E57]">{q.borderColor}</span>
          <div className="flex flex-wrap items-center gap-2">
            {qrBorderColors.map((swatch) => {
              const hex = swatch.hex!;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={`${lang === 'vi' ? swatch.name : swatch.nameEn} (${hex})`}
                  title={`${lang === 'vi' ? swatch.name : swatch.nameEn} (${hex})`}
                  onClick={() => {
                    setBorderColor(hex);
                    if (currentQrMeta) {
                      void onApplyQr({ ...currentQrMeta, showWhiteBg, borderWidth, borderColor: hex });
                    }
                  }}
                  className={`h-6 w-6 rounded-full border cursor-pointer ${
                    borderColor.toUpperCase() === hex.toUpperCase()
                      ? 'ring-2 ring-[#D92D32] ring-offset-2'
                      : 'border-[#D5C9B9]'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-[#665E57]">{q.tips}</p>

      <QrCropModal
        open={cropOpen}
        imageSrc={cropStageSrc}
        initialRect={cropInitialRect}
        onOpenChange={handleCropOpenChange}
        onConfirmCrop={handleConfirmCrop}
        onUseOriginal={handleUseOriginal}
      />
    </div>
  );
}
