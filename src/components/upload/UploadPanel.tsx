import { Plus, Scissors, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { fileToDataUrl } from '../../core/image-processing/imageUtils';
import { AVATAR_MEME_SAMPLES, STUDIO_IMAGES } from '../../data/assets';
import { createId } from '../../utils/id';
import { Button } from '../ui/button';

interface UploadPanelProps {
  onAddImage: (src: string, name: string) => void;
  onOpenStickerStudio: (src?: string, name?: string) => void;
}

export function UploadPanel({ onAddImage, onOpenStickerStudio }: UploadPanelProps) {
  const { t, lang } = useI18n();
  const { uploads, addUpload, removeUpload } = useSessionAssets();
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const u = t.editor.uploadPanel;

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const file of files) {
      try {
        const res = await fileToDataUrl(file);
        await addUpload({
          id: createId('up'),
          name: file.name,
          dataUrl: res.dataUrl,
          width: res.width,
          height: res.height,
          createdAt: Date.now(),
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tải ảnh.', 'error');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFiles}
        />
        <Button className="w-full" onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" />
          {u.button}
        </Button>
        <Button variant="gold" className="w-full" onClick={() => onOpenStickerStudio()}>
          <Scissors className="h-4 w-4" />
          {u.openStickerStudio}
        </Button>
        <p className="text-[11px] leading-relaxed text-[#665E57]">{u.subtitle}</p>
      </div>

      {/* User uploads */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <h4 className="text-xs font-semibold text-[#252525]">{u.yourUploads}</h4>
        {uploads.length === 0 ? (
          <p className="text-xs leading-relaxed text-[#665E57]">{u.empty}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {uploads.map((item) => (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-lg border border-[#EAE0D2] bg-[#FFF9F0]"
              >
                <img
                  src={item.dataUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full object-cover"
                />
                <div className="flex items-center justify-between gap-1 border-t border-[#EAE0D2] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => onAddImage(item.dataUrl, item.name)}
                    title={u.addToCanvas}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    {u.addToCanvas.split(' ')[0]}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStickerStudio(item.dataUrl, item.name.replace(/\.[^.]+$/, ''))}
                    title={u.makeSticker}
                    className="rounded p-1 text-[#9F1D25] hover:bg-[#FFF9F0] cursor-pointer"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeUpload(item.id)}
                    aria-label="Delete"
                    className="rounded p-1 text-[#665E57] hover:bg-[#FFF9F0] hover:text-[#D92D32] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick sample portraits */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <h4 className="text-xs font-semibold text-[#252525]">{u.samples}</h4>
        <div className="grid grid-cols-2 gap-2">
          {[
            { src: STUDIO_IMAGES.portraitWoman, label: 'Minh Anh' },
            { src: STUDIO_IMAGES.portraitMan, label: 'Gia Huy' },
          ].map((sample) => (
            <div key={sample.label} className="overflow-hidden rounded-lg border border-[#EAE0D2] bg-white">
              <img
                src={sample.src}
                alt={sample.label}
                referrerPolicy="no-referrer"
                className="aspect-[3/4] w-full object-cover object-top"
              />
              <div className="flex items-center gap-1 p-1">
                <button
                  type="button"
                  onClick={() => onAddImage(sample.src, sample.label)}
                  className="flex-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  + {sample.label}
                </button>
                <button
                  type="button"
                  title={u.makeSticker}
                  onClick={() => onOpenStickerStudio(sample.src, sample.label)}
                  className="rounded p-1 text-[#9F1D25] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <Scissors className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Cute meme avatar samples */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <h4 className="text-xs font-semibold text-[#252525]">{u.memeSamples}</h4>
        <div className="grid grid-cols-3 gap-1.5">
          {AVATAR_MEME_SAMPLES.map((sample) => {
            const label = lang === 'vi' ? sample.label : sample.labelEn;
            return (
              <div
                key={sample.id}
                className="overflow-hidden rounded-lg border border-[#EAE0D2] bg-white"
              >
                <button
                  type="button"
                  title={`${u.addToCanvas}: ${label}`}
                  onClick={() => onAddImage(sample.src, label)}
                  className="block aspect-square w-full overflow-hidden bg-[#FFF4E8] cursor-pointer"
                >
                  <img
                    src={sample.src}
                    alt={label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full scale-105 object-cover transition-transform duration-150 hover:scale-110"
                  />
                </button>
                <div className="flex items-center justify-between gap-0.5 border-t border-[#EAE0D2] px-1 py-0.5">
                  <button
                    type="button"
                    title={label}
                    onClick={() => onAddImage(sample.src, label)}
                    className="min-w-0 flex-1 truncate text-left text-[10px] font-medium text-[#252525] hover:text-[#D92D32] cursor-pointer"
                  >
                    + {label}
                  </button>
                  <button
                    type="button"
                    title={u.makeSticker}
                    aria-label={`${u.makeSticker}: ${label}`}
                    onClick={() => onOpenStickerStudio(sample.src, label)}
                    className="shrink-0 rounded p-0.5 text-[#9F1D25] hover:bg-[#FFF9F0] cursor-pointer"
                  >
                    <Scissors className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
