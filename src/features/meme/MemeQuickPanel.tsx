import { Upload } from 'lucide-react';
import { useRef } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { Button } from '../../components/ui/button';
import { Textarea } from '../../components/ui/input';
import { fileToDataUrl } from '../../core/image-processing/imageUtils';
import { AVATAR_MEME_SAMPLES } from '../../data/assets';

interface MemeQuickPanelProps {
  topText: string;
  bottomText: string;
  onChangeTop: (v: string) => void;
  onChangeBottom: (v: string) => void;
  onReplaceMemeImage: (src: string, name: string) => void;
}

export function MemeQuickPanel({
  topText,
  bottomText,
  onChangeTop,
  onChangeBottom,
  onReplaceMemeImage,
}: MemeQuickPanelProps) {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const m = t.editor.memeQuick;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await fileToDataUrl(file);
      onReplaceMemeImage(res.dataUrl, file.name);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tải ảnh.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{m.title}</h3>
        <p className="text-xs leading-relaxed text-[#665E57]">{m.desc}</p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFile}
      />
      <Button className="w-full" onClick={() => fileRef.current?.click()}>
        <Upload className="h-4 w-4" />
        {m.uploadImage}
      </Button>

      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <p className="text-xs font-semibold text-[#252525]">{m.memeSamples}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {AVATAR_MEME_SAMPLES.map((sample) => {
            const label = lang === 'vi' ? sample.label : sample.labelEn;
            return (
              <button
                key={sample.id}
                type="button"
                title={label}
                onClick={() => onReplaceMemeImage(sample.src, label)}
                className="group flex flex-col gap-1 overflow-hidden rounded-lg border border-[#EAE0D2] bg-[#FFFBF6] p-1 text-center transition-colors hover:border-[#D92D32]/60 hover:bg-[#FFF4E8] cursor-pointer"
              >
                <span className="aspect-square w-full overflow-hidden rounded-md bg-[#FFF4E8]">
                  <img
                    src={sample.src}
                    alt={label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full scale-105 object-cover transition-transform duration-150 group-hover:scale-110"
                  />
                </span>
                <span className="w-full truncate text-[10px] font-medium text-[#252525]">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-[#EAE0D2] pt-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{m.topText}</label>
          <Textarea value={topText} onChange={(e) => onChangeTop(e.target.value)} rows={2} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{m.bottomText}</label>
          <Textarea value={bottomText} onChange={(e) => onChangeBottom(e.target.value)} rows={2} />
        </div>
      </div>
    </div>
  );
}
