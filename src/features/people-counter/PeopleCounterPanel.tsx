import { Plus, Scissors, Trash2, Type, Upload, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { fileToDataUrl } from '../../core/image-processing/imageUtils';
import { STUDIO_IMAGES } from '../../data/assets';
import type { PersonEntry } from '../../types';
import { createId } from '../../utils/id';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

interface PeopleCounterPanelProps {
  people: PersonEntry[];
  title: string;
  subtitle: string;
  onChangeTitle: (value: string) => void;
  onChangeSubtitle: (value: string) => void;
  onAddPerson: (src: string, name: string) => void;
  onRenamePerson: (id: string, name: string) => void;
  onRemovePerson: (id: string) => void;
  onSelectPerson: (id: string) => void;
  onAddPersonLabel: (id: string) => void;
  onOpenStickerStudio: (src?: string, name?: string) => void;
}

export function PeopleCounterPanel({
  people,
  title,
  subtitle,
  onChangeTitle,
  onChangeSubtitle,
  onAddPerson,
  onRenamePerson,
  onRemovePerson,
  onSelectPerson,
  onAddPersonLabel,
  onOpenStickerStudio,
}: PeopleCounterPanelProps) {
  const { t } = useI18n();
  const { stickers, addSticker } = useSessionAssets();
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const p = t.editor.peoplePanel;

  const [localTitle, setLocalTitle] = useState(title);
  const [localSub, setLocalSub] = useState(subtitle);

  useEffect(() => setLocalTitle(title), [title]);
  useEffect(() => setLocalSub(subtitle), [subtitle]);

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const file of files) {
      try {
        const res = await fileToDataUrl(file, { maxDimension: 1024 });
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || p.defaultPerson;
        await addSticker({
          id: createId('stk'),
          name: cleanName,
          dataUrl: res.dataUrl,
          originalDataUrl: res.dataUrl,
          width: res.width,
          height: res.height,
          hasTransparentBg: false,
          borderWidth: 0,
          shadowEnabled: false,
          createdAt: Date.now(),
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tải ảnh.', 'error');
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Live auto count */}
      <div className="flex items-baseline justify-between rounded-xl bg-[#9F1D25] px-4 py-3 text-white">
        <span className="text-xs font-medium text-[#FFF9F0]/85">{p.countLabel}</span>
        <span className="text-2xl font-bold tabular-nums text-[#E7B84B]">
          {people.length} <span className="text-xs font-normal text-[#FFF9F0]">{p.peopleUnit}</span>
        </span>
      </div>

      {/* Title & subtitle */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{p.titleField}</label>
          <Input
            value={localTitle}
            onChange={(e) => {
              setLocalTitle(e.target.value);
              onChangeTitle(e.target.value);
            }}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{p.subtitleField}</label>
          <Input
            value={localSub}
            onChange={(e) => {
              setLocalSub(e.target.value);
              onChangeSubtitle(e.target.value);
            }}
          />
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleMultiUpload}
        />
        <Button size="sm" className="w-full" onClick={() => onOpenStickerStudio()}>
          <Scissors className="h-3.5 w-3.5" />
          {p.openStudio}
        </Button>
        <Button size="sm" variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
          <Upload className="h-3.5 w-3.5" />
          {p.uploadMulti}
        </Button>
      </div>

      {/* People currently on poster */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <h4 className="text-xs font-semibold text-[#252525]">
          {p.onCanvas} ({people.length})
        </h4>
        {people.length === 0 ? (
          <p className="text-xs leading-relaxed text-[#665E57]">{p.emptyCanvas}</p>
        ) : (
          <div className="space-y-1.5">
            {people.map((person) => (
              <div
                key={person.id}
                className="flex items-center gap-2 rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] p-1.5"
              >
                {person.previewSrc ? (
                  <img
                    src={person.previewSrc}
                    alt={person.name}
                    className="h-9 w-9 shrink-0 rounded object-contain checkerboard-bg"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded bg-white">
                    <UserCheck className="h-4 w-4 text-[#9F1D25]" />
                  </div>
                )}
                <Input
                  value={person.name}
                  onChange={(e) => onRenamePerson(person.id, e.target.value)}
                  onFocus={() => onSelectPerson(person.id)}
                  className="h-8 text-xs"
                />
                <button
                  type="button"
                  onClick={() => onAddPersonLabel(person.id)}
                  title={t.nav.home === 'Trang chủ' ? 'Thêm nhãn tên lên poster' : 'Place name tag on poster'}
                  aria-label="Add name label"
                  className="rounded p-1.5 text-[#665E57] hover:bg-white hover:text-[#9F1D25] cursor-pointer"
                >
                  <Type className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePerson(person.id)}
                  aria-label={p.removePerson}
                  className="rounded p-1.5 text-[#665E57] hover:bg-white hover:text-[#D92D32] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Session sticker tray */}
      <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
        <h4 className="text-xs font-semibold text-[#252525]">{p.stickerBank}</h4>
        {stickers.length === 0 ? (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-[#665E57]">{p.emptyBank}</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { src: STUDIO_IMAGES.portraitWoman, name: 'Minh Anh' },
                { src: STUDIO_IMAGES.portraitMan, name: 'Gia Huy' },
              ].map((sample) => (
                <button
                  key={sample.name}
                  type="button"
                  onClick={() => onOpenStickerStudio(sample.src, sample.name)}
                  className="overflow-hidden rounded-lg border border-[#EAE0D2] bg-white text-left hover:border-[#D92D32] cursor-pointer"
                >
                  <img
                    src={sample.src}
                    alt={sample.name}
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full object-cover object-top"
                  />
                  <span className="block px-2 py-1 text-[11px] font-medium text-[#252525] truncate">
                    {p.sampleAdd}: {sample.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {stickers.map((stk) => (
              <div
                key={stk.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-tet-person', JSON.stringify({ src: stk.dataUrl, name: stk.name }));
                }}
                className="overflow-hidden rounded-lg border border-[#EAE0D2] bg-white"
              >
                <div className="checkerboard-bg flex aspect-square items-center justify-center p-1.5">
                  <img src={stk.dataUrl} alt={stk.name} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex items-center justify-between gap-1 border-t border-[#EAE0D2] px-1.5 py-1">
                  <span className="truncate text-[11px] font-medium text-[#252525]">{stk.name}</span>
                  <button
                    type="button"
                    onClick={() => onAddPerson(stk.dataUrl, stk.name)}
                    title={p.addPerson}
                    className="rounded bg-[#D92D32] p-1 text-white hover:bg-[#9F1D25] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
