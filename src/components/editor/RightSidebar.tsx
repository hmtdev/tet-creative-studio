import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  Copy,
  Eye,
  EyeOff,
  Italic,
  Lock,
  Ratio,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { formatAspectRatio } from '../../data/canvasSizes';
import {
  CANVAS_FONTS,
  type LayerItem,
  type QrMeta,
  type SelectedObjectProps,
} from '../../types';
import { Button } from '../ui/button';
import { Input, Textarea } from '../ui/input';
import { Slider } from '../ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';

interface RightSidebarProps {
  selected: SelectedObjectProps | null;
  layers: LayerItem[];
  canvasWidth: number;
  canvasHeight: number;
  onOpenCanvasSize: () => void;
  onUpdate: (patch: Record<string, unknown>) => void;
  onUpdateQrFrame: (patch: Partial<QrMeta>) => void;
  onReorder: (action: 'front' | 'forward' | 'backward' | 'back') => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSelectLayer: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  embedded?: boolean;
}



export function RightSidebar({
  selected,
  layers,
  canvasWidth,
  canvasHeight,
  onOpenCanvasSize,
  onUpdate,
  onUpdateQrFrame,
  onReorder,
  onDuplicate,
  onDelete,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onDeleteLayer,
  embedded,
}: RightSidebarProps) {
  const { t, lang } = useI18n();
  const { swatchColors } = useCommunity();
  const r = t.editor.right;

  const content = (
    <Tabs defaultValue="properties" className="flex h-full flex-col">
      <div className="border-b border-[#EAE0D2] p-3">
        <TabsList>
          <TabsTrigger value="properties">{r.properties}</TabsTrigger>
          <TabsTrigger value="layers">
            {r.layers} ({layers.length})
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="properties" className="editor-scroll flex-1 overflow-y-auto p-4">
        {!selected ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#665E57]">
                  {t.editor.canvasSize.currentCard}
                </span>
                <span className="text-xs font-bold tabular-nums text-[#D92D32]">
                  {formatAspectRatio(canvasWidth, canvasHeight)}
                </span>
              </div>
              <p className="mt-1 text-sm font-semibold tabular-nums text-[#252525]">
                {canvasWidth} × {canvasHeight} px
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={onOpenCanvasSize}
                className="mt-3 w-full"
              >
                <Ratio className="h-3.5 w-3.5" />
                {t.editor.canvasSize.changeBtn}
              </Button>
            </div>
            <p className="px-1 text-center text-xs leading-relaxed text-[#665E57]">
              {r.noSelection}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-[#252525]">{selected.name}</p>
              <div className="flex items-center gap-1">
                <Button
                  size="iconSm"
                  variant="ghost"
                  onClick={() => onToggleLock(selected.id)}
                  title={selected.locked ? r.unlock : r.lock}
                >
                  {selected.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </Button>
                <Button size="iconSm" variant="ghost" onClick={onDuplicate} title={r.duplicate}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button size="iconSm" variant="ghost" onClick={onDelete} title={r.delete}>
                  <Trash2 className="h-3.5 w-3.5 text-[#D92D32]" />
                </Button>
              </div>
            </div>

            {selected.isPerson && (
              <div className="space-y-1 border-t border-[#EAE0D2] pt-3">
                <label className="text-xs font-medium text-[#665E57]">{r.personName}</label>
                <Input
                  value={selected.personName ?? ''}
                  onChange={(e) => onUpdate({ personName: e.target.value })}
                />
              </div>
            )}

            {/* Geometry */}
            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <h4 className="text-xs font-semibold text-[#252525]">{r.position}</h4>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'X', key: 'x', val: selected.x },
                  { label: 'Y', key: 'y', val: selected.y },
                  { label: 'W', key: 'width', val: selected.width },
                  { label: 'H', key: 'height', val: selected.height },
                ].map((f) => (
                  <label key={f.key} className="flex items-center gap-1.5 rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] px-2">
                    <span className="w-3 text-[11px] font-semibold text-[#665E57]">{f.label}</span>
                    <input
                      type="number"
                      value={f.val}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isNaN(n)) onUpdate({ [f.key]: n });
                      }}
                      className="h-8 w-full bg-transparent text-xs tabular-nums text-[#252525] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Rotation & Opacity */}
            <div className="space-y-3 border-t border-[#EAE0D2] pt-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#665E57]">
                  <span>{r.rotation}</span>
                  <span className="tabular-nums">{selected.rotation}°</span>
                </div>
                <Slider
                  value={[selected.rotation]}
                  min={-180}
                  max={180}
                  step={1}
                  onValueChange={([v]) => onUpdate({ rotation: v })}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#665E57]">
                  <span>{r.opacity}</span>
                  <span className="tabular-nums">{Math.round(selected.opacity * 100)}%</span>
                </div>
                <Slider
                  value={[Math.round(selected.opacity * 100)]}
                  min={5}
                  max={100}
                  step={1}
                  onValueChange={([v]) => onUpdate({ opacity: v / 100 })}
                />
              </div>
            </div>

            {/* Text controls */}
            {selected.isText && (
              <div className="space-y-3 border-t border-[#EAE0D2] pt-3">
                <h4 className="text-xs font-semibold text-[#252525]">{r.textProps}</h4>
                <Textarea
                  value={selected.text ?? ''}
                  onChange={(e) => onUpdate({ text: e.target.value })}
                  rows={3}
                  className="text-xs"
                />

                <div className="space-y-1">
                  <label className="text-[11px] text-[#665E57]">{r.fontFamily}</label>
                  <select
                    value={selected.fontFamily ?? 'Be Vietnam Pro'}
                    onChange={(e) => onUpdate({ fontFamily: e.target.value })}
                    className="h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-2 text-xs text-[#252525]"
                  >
                    {CANVAS_FONTS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex flex-1 items-center gap-1.5 rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] px-2">
                    <span className="text-[11px] text-[#665E57]">px</span>
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={selected.fontSize ?? 32}
                      onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                      className="h-8 w-full bg-transparent text-xs tabular-nums focus:outline-none"
                    />
                  </label>
                  <Button
                    size="iconSm"
                    variant={selected.fontWeight === 'bold' || Number(selected.fontWeight) >= 700 ? 'primary' : 'outline'}
                    onClick={() =>
                      onUpdate({
                        fontWeight:
                          selected.fontWeight === 'bold' || Number(selected.fontWeight) >= 700
                            ? 'normal'
                            : 'bold',
                      })
                    }
                    aria-label="Bold"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="iconSm"
                    variant={selected.fontStyle === 'italic' ? 'primary' : 'outline'}
                    onClick={() =>
                      onUpdate({ fontStyle: selected.fontStyle === 'italic' ? 'normal' : 'italic' })
                    }
                    aria-label="Italic"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex items-center gap-1">
                  {(['left', 'center', 'right'] as const).map((al) => {
                    const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
                    return (
                      <Button
                        key={al}
                        size="sm"
                        variant={selected.textAlign === al ? 'primary' : 'outline'}
                        className="flex-1"
                        onClick={() => onUpdate({ textAlign: al })}
                        aria-label={al}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </Button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#665E57]">{r.color}</span>
                    <input
                      type="color"
                      value={selected.fill?.startsWith('#') ? selected.fill : '#252525'}
                      onChange={(e) => onUpdate({ fill: e.target.value })}
                      className="h-6 w-8 cursor-pointer rounded border border-[#EAE0D2]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {swatchColors.map((swatch) => (
                      <button
                        key={swatch.id}
                        type="button"
                        title={`${lang === 'vi' ? swatch.name : swatch.nameEn} (${swatch.hex})`}
                        onClick={() => onUpdate({ fill: swatch.hex })}
                        className="h-5 w-5 rounded-full border border-[#D4C7B5] cursor-pointer"
                        style={{ backgroundColor: swatch.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#665E57]">
                    <span>{r.stroke}</span>
                    <span className="tabular-nums">{selected.strokeWidth ?? 0} px</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selected.stroke?.startsWith('#') ? selected.stroke : '#111111'}
                      onChange={(e) => onUpdate({ stroke: e.target.value })}
                      className="h-6 w-8 shrink-0 cursor-pointer rounded border border-[#EAE0D2]"
                    />
                    <Slider
                      value={[selected.strokeWidth ?? 0]}
                      min={0}
                      max={16}
                      step={1}
                      onValueChange={([v]) =>
                        onUpdate({ strokeWidth: v, stroke: selected.stroke || '#111111' })
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Shape fill */}
            {selected.isShape && (
              <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#252525]">{r.shapeFill}</span>
                  <input
                    type="color"
                    value={selected.shapeFill?.startsWith('#') ? selected.shapeFill : '#D92D32'}
                    onChange={(e) => onUpdate({ fill: e.target.value })}
                    className="h-7 w-10 cursor-pointer rounded border border-[#EAE0D2]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {swatchColors.map((swatch) => (
                    <button
                      key={swatch.id}
                      type="button"
                      title={`${lang === 'vi' ? swatch.name : swatch.nameEn} (${swatch.hex})`}
                      onClick={() => onUpdate({ fill: swatch.hex })}
                      className="h-6 w-6 rounded-full border border-[#D4C7B5] cursor-pointer"
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* QR frame quick settings */}
            {selected.isQr && (
              <div className="space-y-2.5 border-t border-[#EAE0D2] pt-3">
                <h4 className="text-xs font-semibold text-[#252525]">{r.qrSettings}</h4>
                <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selected.qrShowWhiteBg)}
                    onChange={(e) => onUpdateQrFrame({ showWhiteBg: e.target.checked })}
                    className="h-4 w-4 accent-[#D92D32]"
                  />
                  {r.qrWhiteBg}
                </label>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#665E57]">
                    <span>{r.qrBorderWidth}</span>
                    <span className="tabular-nums">{selected.qrBorderWidth ?? 0} px</span>
                  </div>
                  <Slider
                    value={[selected.qrBorderWidth ?? 0]}
                    min={0}
                    max={20}
                    step={2}
                    onValueChange={([v]) => onUpdateQrFrame({ borderWidth: v })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#665E57]">{r.qrBorderColor}</span>
                  <input
                    type="color"
                    value={selected.qrBorderColor || '#E7B84B'}
                    onChange={(e) => onUpdateQrFrame({ borderColor: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-[#EAE0D2]"
                  />
                </div>
                <p className="text-[11px] leading-snug text-[#665E57]">{r.qrKeepRatioNote}</p>
              </div>
            )}

            {/* Layer order */}
            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <h4 className="text-xs font-semibold text-[#252525]">{r.layerOrder}</h4>
              <div className="grid grid-cols-4 gap-1.5">
                <Button size="iconSm" variant="outline" className="w-full" onClick={() => onReorder('front')} title={r.bringFront}>
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                </Button>
                <Button size="iconSm" variant="outline" className="w-full" onClick={() => onReorder('forward')} title={r.bringForward}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button size="iconSm" variant="outline" className="w-full" onClick={() => onReorder('backward')} title={r.sendBackward}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button size="iconSm" variant="outline" className="w-full" onClick={() => onReorder('back')} title={r.sendBack}>
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </TabsContent>

      <TabsContent value="layers" className="editor-scroll flex-1 overflow-y-auto p-3">
        {layers.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#665E57]">{r.emptyLayers}</p>
        ) : (
          <div className="space-y-1">
            {layers.map((layer) => {
              const isSelected = selected?.id === layer.id;
              return (
                <div
                  key={layer.id}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                    isSelected
                      ? 'border-[#D92D32] bg-[#FFF9F0] font-semibold text-[#9F1D25]'
                      : 'border-transparent hover:bg-[#FFF9F0]/70 text-[#252525]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLayer(layer.id)}
                    className="min-w-0 flex-1 truncate text-left cursor-pointer"
                  >
                    {layer.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVisibility(layer.id)}
                    className="rounded p-1 text-[#665E57] hover:text-[#252525] cursor-pointer"
                    aria-label="Toggle visibility"
                  >
                    {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLock(layer.id)}
                    className="rounded p-1 text-[#665E57] hover:text-[#252525] cursor-pointer"
                    aria-label="Toggle lock"
                  >
                    {layer.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(layer.id)}
                    className="rounded p-1 text-[#665E57] hover:text-[#D92D32] cursor-pointer"
                    aria-label="Delete layer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );

  if (embedded) return content;

  return (
    <aside className="h-full w-[268px] shrink-0 border-l border-[#EAE0D2] bg-white">
      {content}
    </aside>
  );
}
