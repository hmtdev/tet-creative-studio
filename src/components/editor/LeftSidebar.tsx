import {
  Flower2,
  Globe,
  LayoutTemplate,
  Loader2,
  Palette,
  QrCode,
  Scissors,
  Search,
  SlidersHorizontal,
  Smile,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import {
  catalogColorToBackground,
  catalogColorToCss,
} from '../../core/firebase/catalogService';
import {
  lookupStickerCode,
  type ModerationStatus,
  type PublicStickerRecord,
} from '../../core/firebase/communityService';
import { isValidStickerCode, normalizeStickerCode } from '../../core/firebase/sanitize';
import { TEXT_PHRASE_PRESETS } from '../../data/backgrounds';
import { getVectorAssetSrc } from '../../data/decorations/tetDecorations';
import type {
  EditorTab,
  PersonEntry,
  QrMeta,
  SessionSticker,
  TemplateBackground,
  TetTemplate,
  ToolCategory,
} from '../../types';
import { AvatarQuickPanel } from '../../features/avatar/AvatarQuickPanel';
import { GreetingCardQuickPanel } from '../../features/greeting-card/GreetingCardQuickPanel';
import { MemeQuickPanel } from '../../features/meme/MemeQuickPanel';
import { PeopleCounterPanel } from '../../features/people-counter/PeopleCounterPanel';
import { QrLixiQuickPanel } from '../../features/qr-lixi/QrLixiQuickPanel';
import { QrPanel } from '../qr/QrPanel';
import { TemplateThumbnail } from '../templates/TemplateThumbnail';
import { Button } from '../ui/button';
import { UploadPanel } from '../upload/UploadPanel';

interface LeftSidebarProps {
  tool: ToolCategory;
  activeTab: EditorTab;
  onChangeTab: (tab: EditorTab) => void;
  currentTemplateId: string | null;
  onSelectTemplate: (tpl: TetTemplate) => void;
  onAddImage: (src: string, name: string) => void;
  onReplaceAvatar: (src: string, name: string) => void;
  onReplaceMemeImage: (src: string, name: string) => void;
  onAddStickerImage: (src: string, name: string) => void;
  onAddVectorAsset: (assetId: string) => void;
  onAddText: (opts: {
    text: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: string | number;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
  }) => void;
  onSetBackground: (bg: TemplateBackground) => void;
  currentQrMeta: QrMeta | null;
  onApplyQr: (meta: QrMeta) => Promise<void>;
  onOpenStickerStudio: (src?: string, name?: string) => void;
  onPublishSticker: (sticker: SessionSticker) => void;
  // Role text values for quick tool panels
  roleValues: {
    title: string;
    subtitle: string;
    greeting: string;
    sender: string;
    recipient: string;
    memeTop: string;
    memeBottom: string;
  };
  onSetRoleText: (
    role: 'title' | 'subtitle' | 'greeting' | 'sender' | 'recipient' | 'meme-top' | 'meme-bottom',
    value: string
  ) => void;
  // People counter
  people: PersonEntry[];
  onAddPerson: (src: string, name: string) => void;
  onRenamePerson: (id: string, name: string) => void;
  onRemovePerson: (id: string) => void;
  onSelectPerson: (id: string) => void;
  onAddPersonLabel: (id: string) => void;
  /** When true, only render the active tab panel content (for mobile bottom sheet) */
  contentOnly?: boolean;
}

export const EDITOR_TABS: Array<{ id: EditorTab; icon: typeof LayoutTemplate }> = [
  { id: 'tool', icon: SlidersHorizontal },
  { id: 'templates', icon: LayoutTemplate },
  { id: 'uploads', icon: Upload },
  { id: 'stickers', icon: Smile },
  { id: 'text', icon: Type },
  { id: 'qr', icon: QrCode },
  { id: 'backgrounds', icon: Palette },
  { id: 'decorations', icon: Flower2 },
];

export function LeftSidebar(props: LeftSidebarProps) {
  const { t, lang } = useI18n();
  const { stickers, removeSticker, deviceProfile } = useSessionAssets();
  const {
    allTemplates,
    approvedStickers,
    loadingCommunity,
    fetchStickerByCode,
    catalogStickers,
    catalogDecorations,
    solidBackgroundColors,
    gradientBackgroundColors,
  } = useCommunity();
  const [tplScope, setTplScope] = useState<'current' | 'all'>('current');
  const [customBg, setCustomBg] = useState('#D92D32');
  const [stickerQuery, setStickerQuery] = useState('');
  const [codeLookup, setCodeLookup] = useState<{
    loading: boolean;
    message: string | null;
    tone?: 'ok' | 'warn' | 'err';
    fetched?: PublicStickerRecord | null;
  }>({ loading: false, message: null });

  const templates = useMemo(
    () =>
      tplScope === 'current'
        ? allTemplates.filter((tpl) => tpl.category === props.tool)
        : allTemplates,
    [allTemplates, props.tool, tplScope]
  );

  const filteredCommunityStickers = useMemo(() => {
    const q = stickerQuery.trim().toLowerCase();
    const norm = normalizeStickerCode(stickerQuery);
    const base =
      codeLookup.fetched && !approvedStickers.some((s) => s.code === codeLookup.fetched?.code)
        ? [codeLookup.fetched, ...approvedStickers]
        : approvedStickers;
    if (!q) return base;
    return base.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        (norm && s.code.includes(norm)) ||
        s.name.toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q)
    );
  }, [approvedStickers, codeLookup.fetched, stickerQuery]);

  const handleLookupStickerCode = async (overrideCode?: string) => {
    const norm = normalizeStickerCode(overrideCode ?? stickerQuery);
    if (!norm) {
      setCodeLookup({ loading: false, message: null });
      return;
    }
    if (!isValidStickerCode(norm)) {
      setCodeLookup({
        loading: false,
        tone: 'warn',
        message:
          lang === 'vi'
            ? 'Nhập mã dạng name-1111 để tra cứu trạng thái duyệt.'
            : 'Enter a code like name-1111 to check review status.',
      });
      return;
    }
    setCodeLookup({ loading: true, message: null });
    try {
      const statusRes = await lookupStickerCode(norm);
      if (!statusRes.exists) {
        setCodeLookup({
          loading: false,
          tone: 'warn',
          message:
            lang === 'vi'
              ? `Không tìm thấy mã "${norm}".`
              : `No sticker found for "${norm}".`,
        });
        return;
      }
      const st: ModerationStatus = statusRes.status ?? 'pending';
      if (st === 'approved') {
        const fetched = await fetchStickerByCode(norm);
        setCodeLookup({
          loading: false,
          tone: 'ok',
          fetched,
          message:
            lang === 'vi'
              ? `Mã "${norm}" đã được duyệt — nhấn vào hình để chèn.`
              : `Code "${norm}" is approved — click to insert.`,
        });
      } else if (st === 'rejected') {
        setCodeLookup({
          loading: false,
          tone: 'err',
          message:
            lang === 'vi'
              ? `Mã "${norm}" đã bị từ chối hoặc đang tạm ẩn.`
              : `Code "${norm}" was rejected or hidden.`,
        });
      } else {
        setCodeLookup({
          loading: false,
          tone: 'warn',
          message:
            lang === 'vi'
              ? `Mã "${norm}" đang chờ Admin kiểm duyệt.`
              : `Code "${norm}" is pending admin review.`,
        });
      }
    } catch {
      setCodeLookup({
        loading: false,
        tone: 'err',
        message:
          lang === 'vi' ? 'Không thể tra cứu mã lúc này.' : 'Could not look up code right now.',
      });
    }
  };

  const renderQuickPanel = () => {
    if (props.tool === 'people-counter') {
      return (
        <PeopleCounterPanel
          people={props.people}
          title={props.roleValues.title}
          subtitle={props.roleValues.subtitle}
          onChangeTitle={(v) => props.onSetRoleText('title', v)}
          onChangeSubtitle={(v) => props.onSetRoleText('subtitle', v)}
          onAddPerson={props.onAddPerson}
          onRenamePerson={props.onRenamePerson}
          onRemovePerson={props.onRemovePerson}
          onSelectPerson={props.onSelectPerson}
          onAddPersonLabel={props.onAddPersonLabel}
          onOpenStickerStudio={props.onOpenStickerStudio}
        />
      );
    }
    if (props.tool === 'qr-lixi') {
      return (
        <QrLixiQuickPanel
          sender={props.roleValues.sender}
          recipient={props.roleValues.recipient}
          greeting={props.roleValues.greeting}
          onChangeSender={(v) => props.onSetRoleText('sender', v)}
          onChangeRecipient={(v) => props.onSetRoleText('recipient', v)}
          onChangeGreeting={(v) => props.onSetRoleText('greeting', v)}
          onOpenQrTab={() => props.onChangeTab('qr')}
        />
      );
    }
    if (props.tool === 'greeting-card') {
      return (
        <GreetingCardQuickPanel
          headline={props.roleValues.title}
          recipient={props.roleValues.recipient}
          greeting={props.roleValues.greeting}
          sender={props.roleValues.sender}
          onChangeHeadline={(v) => props.onSetRoleText('title', v)}
          onChangeRecipient={(v) => props.onSetRoleText('recipient', v)}
          onChangeGreeting={(v) => props.onSetRoleText('greeting', v)}
          onChangeSender={(v) => props.onSetRoleText('sender', v)}
        />
      );
    }
    if (props.tool === 'meme') {
      return (
        <MemeQuickPanel
          topText={props.roleValues.memeTop}
          bottomText={props.roleValues.memeBottom}
          onChangeTop={(v) => props.onSetRoleText('meme-top', v)}
          onChangeBottom={(v) => props.onSetRoleText('meme-bottom', v)}
          onReplaceMemeImage={props.onReplaceMemeImage}
        />
      );
    }
    return (
      <AvatarQuickPanel
        title={props.roleValues.title}
        subtitle={props.roleValues.subtitle}
        onChangeTitle={(v) => props.onSetRoleText('title', v)}
        onChangeSubtitle={(v) => props.onSetRoleText('subtitle', v)}
        onReplaceAvatar={props.onReplaceAvatar}
        onOpenStickerStudio={props.onOpenStickerStudio}
      />
    );
  };

  const renderPanelContent = () => {
    switch (props.activeTab) {
      case 'tool':
        return renderQuickPanel();

      case 'templates':
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#F5ECE0] p-1">
              <button
                type="button"
                onClick={() => setTplScope('current')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tplScope === 'current'
                    ? 'bg-white text-[#252525] shadow-xs'
                    : 'text-[#665E57] hover:text-[#252525]'
                }`}
              >
                {t.tools[props.tool].short}
              </button>
              <button
                type="button"
                onClick={() => setTplScope('all')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tplScope === 'all'
                    ? 'bg-white text-[#252525] shadow-xs'
                    : 'text-[#665E57] hover:text-[#252525]'
                }`}
              >
                {t.templatesPage.all}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => props.onSelectTemplate(tpl)}
                  className={`group overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                    props.currentTemplateId === tpl.id
                      ? 'border-[#D92D32] ring-1 ring-[#D92D32]'
                      : 'border-[#EAE0D2] hover:border-[#D92D32]/60'
                  }`}
                >
                  <div className="flex aspect-square items-center justify-center bg-[#F5ECE0] p-1.5">
                    <TemplateThumbnail
                      template={tpl}
                      className="max-h-full max-w-full rounded shadow-xs"
                    />
                  </div>
                  <p className="truncate bg-white px-2 py-1.5 text-[11px] font-medium text-[#252525]">
                    {lang === 'vi' ? tpl.name : tpl.nameEn}
                  </p>
                </button>
              ))}
            </div>
          </div>
        );

      case 'uploads':
        return (
          <UploadPanel
            onAddImage={props.onAddImage}
            onOpenStickerStudio={props.onOpenStickerStudio}
          />
        );

      case 'stickers':
        return (
          <div className="space-y-4">
            <Button
              size="sm"
              variant="gold"
              className="w-full"
              onClick={() => props.onOpenStickerStudio()}
            >
              <Scissors className="h-3.5 w-3.5" />
              {t.editor.uploadPanel.openStickerStudio}
            </Button>

            {stickers.length > 0 && (
              <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
                <h4 className="text-xs font-semibold text-[#252525]">
                  {t.editor.peoplePanel.stickerBank}
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  {stickers.map((stk) => (
                    <div
                      key={stk.id}
                      className="group relative overflow-hidden rounded-lg border border-[#EAE0D2] bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => props.onAddStickerImage(stk.dataUrl, stk.name)}
                        className="checkerboard-bg flex aspect-square w-full items-center justify-center p-1 cursor-pointer"
                        title={stk.name}
                      >
                        <img
                          src={stk.dataUrl}
                          alt={stk.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onPublishSticker(stk)}
                        title={lang === 'vi' ? 'Gửi lên công khai' : 'Submit public'}
                        aria-label={lang === 'vi' ? 'Gửi lên công khai' : 'Submit public'}
                        className="absolute left-0.5 top-0.5 rounded bg-white/95 p-0.5 text-[#9F1D25] shadow-2xs transition-colors hover:bg-[#FFF4E8] cursor-pointer"
                      >
                        <Globe className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSticker(stk.id)}
                        aria-label="Delete"
                        className="absolute right-0.5 top-0.5 rounded bg-white/90 p-0.5 text-[#665E57] opacity-0 transition-opacity hover:text-[#D92D32] group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Community approved stickers + exact code lookup */}
            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#252525]">
                  {lang === 'vi' ? 'Sticker cộng đồng' : 'Community stickers'}
                </h4>
                <span className="text-[10px] tabular-nums text-[#665E57]">
                  {approvedStickers.length}
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLookupStickerCode();
                }}
                className="flex gap-1"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#665E57]" />
                  <input
                    type="text"
                    value={stickerQuery}
                    onChange={(e) => {
                      setStickerQuery(e.target.value);
                      if (!e.target.value.trim()) {
                        setCodeLookup({ loading: false, message: null });
                      }
                    }}
                    placeholder={
                      lang === 'vi' ? 'Tìm mã (vd: name-1111)...' : 'Search code (name-1111)...'
                    }
                    className="h-8 w-full rounded-lg border border-[#EAE0D2] bg-white pl-7 pr-2 text-xs text-[#252525] placeholder:text-[#8E847A] focus:border-[#D92D32] focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={codeLookup.loading || !stickerQuery.trim()}
                  className="h-8 px-2 text-[11px]"
                >
                  {codeLookup.loading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : lang === 'vi' ? (
                    'Tra'
                  ) : (
                    'Find'
                  )}
                </Button>
              </form>
              {deviceProfile.submittedStickers.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#665E57]">
                  <span>{lang === 'vi' ? 'Đã gửi:' : 'Yours:'}</span>
                  {deviceProfile.submittedStickers.slice(0, 4).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setStickerQuery(item.code);
                        void handleLookupStickerCode(item.code);
                      }}
                      className="font-mono text-[#9F1D25] underline-offset-2 hover:underline cursor-pointer"
                    >
                      {item.code}
                    </button>
                  ))}
                </div>
              )}
              {codeLookup.message && (
                <p
                  className={`text-[11px] leading-snug ${
                    codeLookup.tone === 'ok'
                      ? 'text-emerald-700'
                      : codeLookup.tone === 'err'
                        ? 'text-[#D92D32]'
                        : 'text-amber-700'
                  }`}
                >
                  {codeLookup.message}
                </p>
              )}
              {loadingCommunity && approvedStickers.length === 0 ? (
                <p className="text-[11px] text-[#665E57]">
                  {lang === 'vi' ? 'Đang tải...' : 'Loading...'}
                </p>
              ) : filteredCommunityStickers.length === 0 ? (
                <p className="text-[11px] leading-relaxed text-[#665E57]">
                  {lang === 'vi'
                    ? 'Chưa có sticker cộng đồng phù hợp. Bạn có thể tạo sticker rồi bấm biểu tượng gửi công khai.'
                    : 'No matching community stickers yet. Create one and submit it publicly.'}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {filteredCommunityStickers.map((stk) => (
                    <button
                      key={stk.code}
                      type="button"
                      onClick={() => props.onAddStickerImage(stk.imageDataUrl, stk.name)}
                      title={`${stk.name} (${stk.code})`}
                      className="group overflow-hidden rounded-lg border border-[#EAE0D2] bg-white text-left transition-colors hover:border-[#D92D32] cursor-pointer"
                    >
                      <span className="checkerboard-bg flex aspect-square w-full items-center justify-center p-1">
                        <img
                          src={stk.imageDataUrl}
                          alt={stk.name}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </span>
                      <span className="block truncate border-t border-[#EAE0D2] px-1 py-0.5 text-center font-mono text-[9px] text-[#665E57]">
                        {stk.code}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <h4 className="text-xs font-semibold text-[#252525]">Sticker Tết</h4>
              <div className="grid grid-cols-3 gap-2">
                {catalogStickers.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => props.onAddVectorAsset(asset.id)}
                    title={lang === 'vi' ? asset.name : asset.nameEn}
                    className="flex aspect-square items-center justify-center rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] p-2 transition-colors hover:border-[#D92D32] hover:bg-white cursor-pointer"
                  >
                    <img
                      src={getVectorAssetSrc(asset)}
                      alt={lang === 'vi' ? asset.name : asset.nameEn}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'text':
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  props.onAddText({
                    text: 'Chúc Mừng Năm Mới',
                    fontSize: 68,
                    fontFamily: 'Playfair Display',
                    fontWeight: 'bold',
                    fill: '#9F1D25',
                  })
                }
                className="w-full rounded-lg border border-[#EAE0D2] bg-[#FFF9F0] px-3 py-3 text-left font-serif text-lg font-bold text-[#252525] hover:border-[#D92D32] cursor-pointer"
              >
                {t.editor.textPanel.addHeading}
              </button>
              <button
                type="button"
                onClick={() =>
                  props.onAddText({
                    text: 'Xuân Đinh Mùi 2027',
                    fontSize: 42,
                    fontFamily: 'Be Vietnam Pro',
                    fontWeight: 600,
                    fill: '#D92D32',
                  })
                }
                className="w-full rounded-lg border border-[#EAE0D2] bg-white px-3 py-2.5 text-left text-sm font-semibold text-[#252525] hover:border-[#D92D32] cursor-pointer"
              >
                {t.editor.textPanel.addSubheading}
              </button>
              <button
                type="button"
                onClick={() =>
                  props.onAddText({
                    text: 'Chúc bạn một năm mới bình an, sức khỏe và nhiều niềm vui.',
                    fontSize: 32,
                    fontFamily: 'Lora',
                    fontWeight: 'normal',
                    fill: '#252525',
                  })
                }
                className="w-full rounded-lg border border-[#EAE0D2] bg-white px-3 py-2 text-left text-xs text-[#665E57] hover:border-[#D92D32] cursor-pointer"
              >
                {t.editor.textPanel.addBody}
              </button>
              <button
                type="button"
                onClick={() =>
                  props.onAddText({
                    text: 'LÌ XÌ ĐẦU NĂM',
                    fontSize: 72,
                    fontFamily: 'Oswald',
                    fontWeight: 'bold',
                    fill: '#FFFFFF',
                    stroke: '#111111',
                    strokeWidth: 7,
                  })
                }
                className="w-full rounded-lg border border-[#EAE0D2] bg-[#252525] px-3 py-2.5 text-left text-sm font-bold tracking-wide text-white hover:bg-[#333] cursor-pointer"
              >
                {t.editor.textPanel.addMemeText}
              </button>
            </div>

            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <h4 className="text-xs font-semibold text-[#252525]">
                {t.editor.textPanel.presets}
              </h4>
              <div className="space-y-1.5">
                {TEXT_PHRASE_PRESETS.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() =>
                      props.onAddText({
                        text: phrase,
                        fontSize: 48,
                        fontFamily: 'Dancing Script',
                        fontWeight: 'bold',
                        fill: '#E7B84B',
                      })
                    }
                    className="w-full rounded-lg border border-[#EAE0D2] bg-white px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'qr':
        return <QrPanel currentQrMeta={props.currentQrMeta} onApplyQr={props.onApplyQr} />;

      case 'backgrounds':
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#252525]">{t.editor.bgPanel.solids}</h4>
              <div className="grid grid-cols-5 gap-2">
                {solidBackgroundColors.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    title={`${lang === 'vi' ? bg.name : bg.nameEn} (${bg.hex})`}
                    onClick={() => props.onSetBackground(catalogColorToBackground(bg))}
                    className="aspect-square rounded-lg border border-[#D7CBB9] transition-transform hover:scale-105 cursor-pointer"
                    style={{ backgroundColor: bg.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <h4 className="text-xs font-semibold text-[#252525]">
                {t.editor.bgPanel.gradients}
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {gradientBackgroundColors.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => props.onSetBackground(catalogColorToBackground(bg))}
                    className="overflow-hidden rounded-lg border border-[#EAE0D2] text-left cursor-pointer"
                  >
                    <div className="h-12 w-full" style={{ background: catalogColorToCss(bg) }} />
                    <span className="block truncate bg-white px-2 py-1 text-[11px] text-[#252525]">
                      {lang === 'vi' ? bg.name : bg.nameEn}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#EAE0D2] pt-3">
              <label className="text-xs font-semibold text-[#252525]">
                {t.editor.bgPanel.customColor}
              </label>
              <input
                type="color"
                value={customBg}
                onChange={(e) => {
                  setCustomBg(e.target.value);
                  props.onSetBackground(e.target.value);
                }}
                className="h-8 w-12 cursor-pointer rounded border border-[#EAE0D2] bg-white p-0.5"
              />
            </div>
          </div>
        );

      case 'decorations':
        return (
          <div className="grid grid-cols-2 gap-2">
            {catalogDecorations.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => props.onAddVectorAsset(asset.id)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-2.5 text-center transition-colors hover:border-[#D92D32] hover:bg-white cursor-pointer"
              >
                <div className="flex h-16 w-full items-center justify-center">
                  <img
                    src={getVectorAssetSrc(asset)}
                    alt={lang === 'vi' ? asset.name : asset.nameEn}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <span className="w-full truncate text-[11px] font-medium text-[#252525]">
                  {lang === 'vi' ? asset.name : asset.nameEn}
                </span>
              </button>
            ))}
          </div>
        );
    }
  };

  if (props.contentOnly) {
    return <div className="p-4">{renderPanelContent()}</div>;
  }

  return (
    <aside className="flex h-full shrink-0 border-r border-[#EAE0D2] bg-white">
      {/* Narrow icon rail */}
      <nav
        aria-label="Editor tools"
        className="flex w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-[#EAE0D2] bg-[#FFF9F0] py-2 editor-scroll"
      >
        {EDITOR_TABS.map(({ id, icon: Icon }) => {
          const active = props.activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => props.onChangeTab(id)}
              className={`flex w-14 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D92D32] text-white'
                  : 'text-[#665E57] hover:bg-white hover:text-[#252525]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-full truncate px-1">{t.editor.tabs[id]}</span>
            </button>
          );
        })}
      </nav>

      {/* Active drawer */}
      <div className="editor-scroll w-[272px] overflow-y-auto p-4">
        {renderPanelContent()}
      </div>
    </aside>
  );
}
