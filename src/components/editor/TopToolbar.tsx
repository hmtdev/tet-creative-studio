import {
  ArrowLeft,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  FileUp,
  Globe,
  MoreHorizontal,
  Ratio,
  Redo2,
  Save,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { formatAspectRatio } from '../../data/canvasSizes';
import { Button } from '../ui/button';

interface TopToolbarProps {
  designName: string;
  onChangeName: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  canvasWidth: number;
  canvasHeight: number;
  onOpenCanvasSize: () => void;
  saveStatus: 'saved' | 'saving';
  onBack: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveNow: () => void;
  onNewProject: () => void;
  onClearCanvas: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onPreview: () => void;
  onDownload: () => void;
  onPublishTemplate: () => void;
  isAdmin?: boolean;
  isEditingCloudTemplate?: boolean;
  onNavigateAdmin?: () => void;
}

export function TopToolbar({
  designName,
  onChangeName,
  canUndo,
  canRedo,
  canvasWidth,
  canvasHeight,
  onOpenCanvasSize,
  saveStatus,
  onBack,
  onUndo,
  onRedo,
  onSaveNow,
  onNewProject,
  onClearCanvas,
  onExportJson,
  onImportJson,
  onPreview,
  onDownload,
  onPublishTemplate,
  isAdmin,
  isEditingCloudTemplate,
  onNavigateAdmin,
}: TopToolbarProps) {
  const { t, lang } = useI18n();
  const e = t.editor;
  const publishLabel = isAdmin
    ? isEditingCloudTemplate
      ? lang === 'vi'
        ? 'Cập nhật mẫu'
        : 'Update template'
      : lang === 'vi'
        ? 'Lưu thành mẫu'
        : 'Save template'
    : lang === 'vi'
      ? 'Chia sẻ mẫu'
      : 'Share template';
  const [menuOpen, setMenuOpen] = useState(false);
  const jsonRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="relative z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#EAE0D2] bg-white px-2.5 sm:h-14 sm:gap-4 sm:px-4">
      {/* Left: Back + Name */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
        <Button size="sm" variant="ghost" onClick={onBack} className="px-2">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden md:inline">{e.back}</span>
        </Button>
        {isAdmin && onNavigateAdmin && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onNavigateAdmin}
            title={lang === 'vi' ? 'Quay lại trang Quản trị' : 'Back to Admin dashboard'}
            aria-label={lang === 'vi' ? 'Trang quản trị' : 'Admin dashboard'}
            className="px-2 text-[#9F1D25] hover:bg-[#FFF2E4] hover:text-[#9F1D25]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span className="hidden lg:inline">{lang === 'vi' ? 'Quản trị' : 'Admin'}</span>
          </Button>
        )}
        <div className="h-5 w-px bg-[#EAE0D2] hidden sm:block" />
        <input
          type="text"
          value={designName}
          onChange={(ev) => onChangeName(ev.target.value)}
          aria-label="Design name"
          className="min-w-0 max-w-[160px] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[#252525] transition-colors hover:border-[#EAE0D2] focus:border-[#D92D32] focus:bg-white focus:outline-none sm:max-w-[260px]"
        />
        <span className="hidden text-xs text-[#665E57] whitespace-nowrap lg:inline">
          {saveStatus === 'saving' ? e.saving : e.saved}
        </span>
      </div>

      {/* Center: Canvas size + Undo / Redo */}
      <div className="flex items-center gap-0.5 sm:gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={onOpenCanvasSize}
          title={`${e.canvasSize.button} (${canvasWidth} × ${canvasHeight})`}
          aria-label={e.canvasSize.button}
          className="mr-0.5 gap-1.5 px-2 text-xs font-medium tabular-nums sm:mr-1 sm:px-2.5"
        >
          <Ratio className="h-3.5 w-3.5 text-[#D92D32]" />
          <span>{formatAspectRatio(canvasWidth, canvasHeight)}</span>
          <span className="hidden text-[#665E57] xl:inline">
            · {canvasWidth}×{canvasHeight}
          </span>
        </Button>
        <Button
          size="iconSm"
          variant="ghost"
          disabled={!canUndo}
          onClick={onUndo}
          title={e.undo}
          aria-label={e.undo}
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          size="iconSm"
          variant="ghost"
          disabled={!canRedo}
          onClick={onRedo}
          title={e.redo}
          aria-label={e.redo}
        >
          <Redo2 className="h-4 w-4" />
        </Button>

        {/* Project menu */}
        <div className="relative ml-0.5">
          <Button
            size="iconSm"
            variant="ghost"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Project options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-[#EAE0D2] bg-white p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSaveNow();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5 text-[#665E57]" />
                  {e.saveNow}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNewProject();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-[#665E57]" />
                  {e.newProject}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onClearCanvas();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#D92D32] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {e.clearProject}
                </button>
                <div className="my-1 h-px bg-[#EAE0D2]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportJson();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#665E57]" />
                  {e.backupJson}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    jsonRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#665E57]" />
                  {e.restoreJson}
                </button>
                <div className="my-1 h-px bg-[#EAE0D2]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onPublishTemplate();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#9F1D25] hover:bg-[#FFF9F0] cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {publishLabel}
                </button>
                {isAdmin && onNavigateAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigateAdmin();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#252525] hover:bg-[#FFF9F0] cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#665E57]" />
                    {lang === 'vi' ? 'Trang quản trị' : 'Admin dashboard'}
                  </button>
                )}
              </div>
            </>
          )}
          <input
            ref={jsonRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = '';
              if (file) onImportJson(file);
            }}
          />
        </div>
      </div>

      {/* Right: Publish template + Preview + Download */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <Button
          size="sm"
          variant={isAdmin ? 'gold' : 'outline'}
          onClick={onPublishTemplate}
          title={publishLabel}
          aria-label={publishLabel}
          className="px-2.5"
        >
          <Globe className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{publishLabel}</span>
        </Button>
        <Button size="sm" variant="outline" onClick={onPreview} className="px-2.5">
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{e.preview}</span>
        </Button>
        <Button size="sm" variant="primary" onClick={onDownload} className="px-3">
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{e.download}</span>
        </Button>
      </div>
    </header>
  );
}
