import { Scissors } from 'lucide-react';
import { useI18n } from '../../app/providers/I18nProvider';
import { AVATAR_MEME_SAMPLES, STUDIO_IMAGES } from '../../data/assets';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

interface AvatarQuickPanelProps {
  title: string;
  subtitle: string;
  onChangeTitle: (v: string) => void;
  onChangeSubtitle: (v: string) => void;
  onReplaceAvatar: (src: string, name: string) => void;
  onOpenStickerStudio: (src?: string, name?: string) => void;
}

export function AvatarQuickPanel({
  title,
  subtitle,
  onChangeTitle,
  onChangeSubtitle,
  onReplaceAvatar,
  onOpenStickerStudio,
}: AvatarQuickPanelProps) {
  const { t, lang } = useI18n();
  const a = t.editor.avatarQuick;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{a.title}</h3>
        <p className="text-xs leading-relaxed text-[#665E57]">{a.desc}</p>
      </div>

      <Button className="w-full" variant="primary" onClick={() => onOpenStickerStudio()}>
        <Scissors className="h-4 w-4" />
        {a.uploadPortrait}
      </Button>

      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <p className="text-xs font-semibold text-[#252525]">{a.memeSamples}</p>
        <div className="grid grid-cols-3 gap-2">
          {AVATAR_MEME_SAMPLES.map((sample) => {
            const label = lang === 'vi' ? sample.label : sample.labelEn;
            return (
              <button
                key={sample.id}
                type="button"
                title={label}
                onClick={() => onReplaceAvatar(sample.src, label)}
                className="group flex flex-col items-center gap-1 rounded-xl border border-[#EAE0D2] bg-[#FFFBF6] p-1.5 text-center transition-colors hover:border-[#D92D32]/60 hover:bg-[#FFF4E8] cursor-pointer"
              >
                <span className="aspect-square w-full overflow-hidden rounded-full bg-[#FFF4E8] ring-1 ring-[#EAE0D2]">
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

      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onReplaceAvatar(STUDIO_IMAGES.portraitWoman, 'Minh Anh')}
        >
          {a.sampleWoman}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onReplaceAvatar(STUDIO_IMAGES.portraitMan, 'Gia Huy')}
        >
          {a.sampleMan}
        </Button>
      </div>

      <div className="space-y-2.5 border-t border-[#EAE0D2] pt-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{a.titleField}</label>
          <Input value={title} onChange={(e) => onChangeTitle(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{a.subtitleField}</label>
          <Input value={subtitle} onChange={(e) => onChangeSubtitle(e.target.value)} />
        </div>
      </div>
    </div>
  );
}
