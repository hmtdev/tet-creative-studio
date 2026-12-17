import {
  Check,
  Copy,
  Eye,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Plus,
  Sliders,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import type { ResizeMode } from '../../core/canvas/CanvasController';
import type { ExportOptions } from '../../core/export-engine/exportEngine';
import {
  getAiRequestByIdAdmin,
  updateAiRequestAdmin,
  type AiRequestRecord,
} from '../../core/firebase/aiRequestService';
import type { ModerationStatus } from '../../core/firebase/communityService';
import { fileToDataUrl, triggerDownload } from '../../core/image-processing/imageUtils';
import { getAiTemplateRecord, getProject } from '../../core/storage/projectStorage';
import { formatAspectRatio } from '../../data/canvasSizes';
import { getDefaultTemplateForTool, getTemplateById } from '../../data/templates';
import { useEditor } from '../../hooks/useEditor';
import type {
  EditorTab,
  QrMeta,
  SavedProject,
  SessionSticker,
  TetTemplate,
  ToolCategory,
} from '../../types';
import { createId } from '../../utils/id';
import {
  PublishStickerModal,
  type StickerDraftForPublish,
} from '../community/PublishStickerModal';
import { PublishTemplateModal } from '../community/PublishTemplateModal';
import { ExportModal } from '../export/ExportModal';
import { StickerStudioModal } from '../sticker/StickerStudioModal';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { CanvasSizeModal } from './CanvasSizeModal';
import { EDITOR_TABS, LeftSidebar } from './LeftSidebar';
import { PreviewModal } from './PreviewModal';
import { RightSidebar } from './RightSidebar';
import { TopToolbar } from './TopToolbar';

interface EditorWorkspaceProps {
  tool: ToolCategory;
  initialTemplateId?: string | null;
  initialProjectId?: string | null;
  initialRequestId?: string | null;
  onNavigateHome: () => void;
  onNavigateAdmin?: () => void;
}

export function EditorWorkspace({
  tool,
  initialTemplateId,
  initialProjectId,
  initialRequestId,
  onNavigateHome,
  onNavigateAdmin,
}: EditorWorkspaceProps) {
  const { t, lang } = useI18n();
  const { isAdmin, authReady, findTemplateById } = useCommunity();
  const { upsertProject } = useSessionAssets();
  const { notify } = useToast();

  const viewportRef = useRef<HTMLElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [projectId, setProjectId] = useState<string>(() => initialProjectId || createId('proj'));
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [designName, setDesignName] = useState<string>(t.tools[tool].name);
  const [activeTab, setActiveTab] = useState<EditorTab>('tool');
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // Modals
  const [exportOpen, setExportOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stickerStudioOpen, setStickerStudioOpen] = useState(false);
  const [stickerInitialSrc, setStickerInitialSrc] = useState<string | null>(null);
  const [stickerInitialName, setStickerInitialName] = useState<string>('');
  const [sizeModalOpen, setSizeModalOpen] = useState(false);
  const [activeSizePresetId, setActiveSizePresetId] = useState<string | null>(null);
  const [publishStickerDraft, setPublishStickerDraft] = useState<StickerDraftForPublish | null>(
    null
  );
  const [publishStickerOpen, setPublishStickerOpen] = useState(false);
  const [publishTemplateOpen, setPublishTemplateOpen] = useState(false);
  const [publishTemplateThumb, setPublishTemplateThumb] = useState<string | null>(null);
  const [activeTemplateMeta, setActiveTemplateMeta] = useState<{
    id?: string;
    isCloud?: boolean;
    nameEn?: string;
    authorName?: string;
    source?: 'community' | 'admin';
    status?: ModerationStatus;
    featured?: boolean;
    trending?: boolean;
  }>({});
  const [fulfillRequest, setFulfillRequest] = useState<AiRequestRecord | null>(null);
  const [requestDetailOpen, setRequestDetailOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Responsive mobile sheet
  const [mobileSheet, setMobileSheet] = useState<'none' | 'left' | 'properties' | 'layers'>('none');

  // Role text mirror for quick panel
  const [roleValues, setRoleValues] = useState({
    title: '',
    subtitle: '',
    greeting: '',
    sender: '',
    recipient: '',
    memeTop: '',
    memeBottom: '',
  });
  const [currentQrMeta, setCurrentQrMeta] = useState<QrMeta | null>(null);

  const performSaveRef = useRef<() => Promise<void>>(async () => {});

  const scheduleAutosave = useCallback(() => {
    setSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void performSaveRef.current();
    }, 1100);
  }, []);

  const { canvasElRef, getController, state, ready } = useEditor(scheduleAutosave);

  const syncRoleMirrors = useCallback(() => {
    const ctrl = getController();
    if (!ctrl) return;
    setRoleValues({
      title: ctrl.getRoleText('title'),
      subtitle: ctrl.getRoleText('subtitle'),
      greeting: ctrl.getRoleText('greeting'),
      sender: ctrl.getRoleText('sender'),
      recipient: ctrl.getRoleText('recipient'),
      memeTop: ctrl.getRoleText('meme-top'),
      memeBottom: ctrl.getRoleText('meme-bottom'),
    });
    setCurrentQrMeta(ctrl.getQrMeta());
  }, [getController]);

  const fitCanvas = useCallback(() => {
    const ctrl = getController();
    const vp = viewportRef.current;
    if (!ctrl || !vp) return;
    const isMobile = window.innerWidth < 768;
    ctrl.fitToContainer(vp.clientWidth, vp.clientHeight, isMobile ? 20 : 48);
  }, [getController]);

  performSaveRef.current = async () => {
    const ctrl = getController();
    if (!ctrl) return;
    try {
      const record: SavedProject = {
        id: projectId,
        name: designName.trim() || t.editor.untitled,
        category: tool,
        templateId,
        canvasWidth: ctrl.canvasWidth,
        canvasHeight: ctrl.canvasHeight,
        fabricJson: ctrl.toProjectJson(),
        thumbnailDataUrl: ctrl.exportThumbnail(),
        updatedAt: Date.now(),
      };
      await upsertProject(record);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('saved');
    }
  };

  const needsRemoteTemplateAuth = Boolean(
    initialTemplateId &&
      !initialTemplateId.startsWith('ai-tpl-') &&
      !getTemplateById(initialTemplateId)
  );

  // Load initial project or template once canvas (and auth if fetching a remote template) is ready
  useEffect(() => {
    if (!ready) return;
    if (needsRemoteTemplateAuth && !authReady) return;
    const ctrl = getController();
    if (!ctrl) return;
    let cancelled = false;

    const init = async () => {
      setLoading(true);
      setActiveSizePresetId(null);
      try {
        if (initialProjectId) {
          const saved = await getProject(initialProjectId);
          if (saved && !cancelled) {
            setProjectId(saved.id);
            setTemplateId(saved.templateId);
            setDesignName(saved.name);
            setActiveTemplateMeta({});
            await ctrl.loadProjectJson(saved.fabricJson, saved.canvasWidth, saved.canvasHeight);
            syncRoleMirrors();
            fitCanvas();
            return;
          }
        }

        let foundTpl: TetTemplate | undefined;
        if (initialTemplateId?.startsWith('ai-tpl-')) {
          const localAi = await getAiTemplateRecord(initialTemplateId);
          foundTpl = localAi?.template;
        } else if (initialTemplateId) {
          foundTpl = await findTemplateById(initialTemplateId);
        }
        if (initialTemplateId && !foundTpl && !cancelled) {
          notify(
            lang === 'vi'
              ? 'Không tìm thấy mẫu yêu cầu (có thể chưa được duyệt hoặc đã xóa). Đã mở mẫu mặc định.'
              : 'Requested template was not found. Loaded the default template instead.',
            'info'
          );
        }
        const tpl = foundTpl ?? getDefaultTemplateForTool(tool);

        if (cancelled) return;
        setTemplateId(tpl.id);
        setDesignName(lang === 'vi' ? tpl.name : tpl.nameEn);
        const isCloud =
          !tpl.id.startsWith('ai-tpl-') &&
          (tpl.source === 'community' || tpl.source === 'admin');
        setActiveTemplateMeta(
          isCloud
            ? {
                id: tpl.id,
                isCloud: true,
                nameEn: tpl.nameEn,
                authorName: tpl.authorName,
                source: tpl.source as 'community' | 'admin',
                status: tpl.status,
                featured: Boolean(tpl.featured),
                trending: Boolean(tpl.trending),
              }
            : {}
        );
        await ctrl.loadTemplate(tpl);
        if (!cancelled) {
          syncRoleMirrors();
          fitCanvas();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, authReady, needsRemoteTemplateAuth, tool, initialTemplateId, initialProjectId]);

  const appliedRequestTitleRef = useRef<string | null>(null);

  // Load AI request context when Admin opens Editor from "Yêu cầu AI"
  useEffect(() => {
    if (!initialRequestId) {
      setFulfillRequest(null);
      appliedRequestTitleRef.current = null;
      return;
    }
    if (!authReady || !isAdmin) return;
    let active = true;
    void getAiRequestByIdAdmin(initialRequestId)
      .then((rec) => {
        if (!active || !rec) return;
        setFulfillRequest(rec);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authReady, isAdmin, initialRequestId]);

  useEffect(() => {
    if (!fulfillRequest || loading || initialTemplateId || initialProjectId) return;
    if (appliedRequestTitleRef.current === fulfillRequest.id) return;
    appliedRequestTitleRef.current = fulfillRequest.id;
    setDesignName(fulfillRequest.title);
  }, [fulfillRequest, loading, initialTemplateId, initialProjectId]);

  // Refit on window resize
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const ro = new ResizeObserver(() => fitCanvas());
    ro.observe(vp);
    return () => ro.disconnect();
  }, [fitCanvas]);

  // Refit whenever logical canvas dimensions change (resize, template switch, undo/redo)
  useEffect(() => {
    if (ready) fitCanvas();
  }, [ready, state.canvasWidth, state.canvasHeight, fitCanvas]);

  // Keep role mirrors in sync when editing on canvas, undoing, or redoing
  useEffect(() => {
    if (!loading) syncRoleMirrors();
  }, [state.revision, state.selected?.id, loading, syncRoleMirrors]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingInput) return;

      const ctrl = getController();
      if (!ctrl) return;
      const activeObj = ctrl.canvas.getActiveObject() as { isEditing?: boolean } | undefined;
      if (activeObj?.isEditing) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        void ctrl.undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        void ctrl.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void ctrl.duplicateSelected();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void performSaveRef.current().then(() => notify(t.editor.saved, 'success'));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ctrl.canvas.getActiveObjects().length > 0) {
          e.preventDefault();
          ctrl.deleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [getController, notify, t.editor.saved]);

  // Clear pending save timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSelectTemplate = async (tpl: TetTemplate) => {
    const ctrl = getController();
    if (!ctrl) return;
    setLoading(true);
    try {
      setTemplateId(tpl.id);
      setActiveSizePresetId(null);
      setDesignName(lang === 'vi' ? tpl.name : tpl.nameEn);
      const isCloud = tpl.source === 'community' || tpl.source === 'admin';
      setActiveTemplateMeta(
        isCloud
          ? {
              id: tpl.id,
              isCloud: true,
              nameEn: tpl.nameEn,
              authorName: tpl.authorName,
              source: tpl.source as 'community' | 'admin',
              status: tpl.status,
              featured: Boolean(tpl.featured),
              trending: Boolean(tpl.trending),
            }
          : {}
      );
      await ctrl.loadTemplate(tpl);
      syncRoleMirrors();
      fitCanvas();
      scheduleAutosave();
      setMobileSheet('none');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenStickerStudio = (src?: string, name?: string) => {
    setStickerInitialSrc(src ?? null);
    setStickerInitialName(name ?? '');
    setStickerStudioOpen(true);
  };

  const handleRequestPublishSticker = (sticker: SessionSticker) => {
    setPublishStickerDraft({
      name: sticker.name,
      imageSrc: sticker.dataUrl,
      hasTransparentBg: sticker.hasTransparentBg,
    });
    setPublishStickerOpen(true);
  };

  const handleOpenPublishTemplate = () => {
    const ctrl = getController();
    if (!ctrl) return;
    setPublishTemplateThumb(ctrl.exportThumbnail());
    setPublishTemplateOpen(true);
  };

  const handleInsertSticker = async (sticker: SessionSticker) => {
    const ctrl = getController();
    if (!ctrl) return;
    if (tool === 'people-counter') {
      await ctrl.addImageFromUrl(sticker.dataUrl, {
        name: sticker.name,
        isPerson: true,
        personName: sticker.name,
      });
    } else if (tool === 'avatar' && ctrl.hasRole('avatar-slot')) {
      if (sticker.hasTransparentBg) {
        await ctrl.placeCutoutInAvatarSlot(sticker.dataUrl, sticker.name);
      } else {
        await ctrl.addImageFromUrl(sticker.dataUrl, {
          name: sticker.name,
          replaceSlot: 'avatar-slot',
        });
      }
    } else {
      await ctrl.addImageFromUrl(sticker.dataUrl, {
        name: sticker.name,
        maxRatio: tool === 'avatar' ? 0.62 : 0.45,
      });
    }
    setMobileSheet('none');
  };

  const handleDropOnCanvas = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const ctrl = getController();
    if (!ctrl) return;

    const personPayload = e.dataTransfer.getData('application/x-tet-person');
    if (personPayload) {
      try {
        const parsed = JSON.parse(personPayload) as { src: string; name: string };
        await ctrl.addImageFromUrl(parsed.src, {
          name: parsed.name,
          isPerson: true,
          personName: parsed.name,
        });
      } catch {
        // ignore invalid drag payload
      }
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      try {
        const res = await fileToDataUrl(file);
        await ctrl.addImageFromUrl(res.dataUrl, {
          name: file.name,
          isPerson: tool === 'people-counter',
          personName: file.name.replace(/\.[^.]+$/, '').slice(0, 24),
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tải ảnh.', 'error');
      }
    }
  };

  const handleRenderExport = useCallback(
    (options: ExportOptions) => {
      const ctrl = getController();
      if (!ctrl) return null;
      return ctrl.exportDataUrl(options);
    },
    [getController]
  );

  const handleOpenPreview = () => {
    const url = handleRenderExport({
      format: 'png',
      multiplier: 1,
      quality: 1,
      transparentBackground: false,
    });
    setPreviewUrl(url);
    setPreviewOpen(true);
  };

  const handleExportJson = () => {
    const ctrl = getController();
    if (!ctrl) return;
    const payload: SavedProject = {
      id: projectId,
      name: designName,
      category: tool,
      templateId,
      canvasWidth: ctrl.canvasWidth,
      canvasHeight: ctrl.canvasHeight,
      fabricJson: ctrl.toProjectJson(),
      updatedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `tet-studio-${projectId}.json`);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJson = async (file: File) => {
    const ctrl = getController();
    if (!ctrl) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SavedProject;
      if (!parsed.fabricJson || !parsed.canvasWidth || !parsed.canvasHeight) {
        throw new Error('Tệp JSON không đúng định dạng dự án Tet Creative Studio.');
      }
      setProjectId(createId('proj'));
      setTemplateId(parsed.templateId ?? null);
      setActiveTemplateMeta({});
      setActiveSizePresetId(null);
      setDesignName(parsed.name || t.editor.untitled);
      await ctrl.loadProjectJson(parsed.fabricJson, parsed.canvasWidth, parsed.canvasHeight);
      syncRoleMirrors();
      fitCanvas();
      scheduleAutosave();
      notify(t.editor.saved, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể đọc tệp JSON.', 'error');
    }
  };

  const handleApplyCanvasSize = (
    width: number,
    height: number,
    mode: ResizeMode,
    presetId: string | null
  ) => {
    const ctrl = getController();
    if (!ctrl) return;
    setActiveSizePresetId(presetId);
    if (width === ctrl.canvasWidth && height === ctrl.canvasHeight) return;
    ctrl.resizeCanvas(width, height, mode);
    const ratio = formatAspectRatio(width, height);
    notify(
      lang === 'vi'
        ? `Đã đổi khung ảnh sang ${ratio} (${width} × ${height} px).`
        : `Canvas resized to ${ratio} (${width} × ${height} px).`,
      'success'
    );
  };

  const handleNewProject = async () => {
    setProjectId(createId('proj'));
    await handleSelectTemplate(getDefaultTemplateForTool(tool));
  };

  const leftSidebarProps = {
    tool,
    activeTab,
    onChangeTab: setActiveTab,
    currentTemplateId: templateId,
    onSelectTemplate: (tpl: TetTemplate) => void handleSelectTemplate(tpl),
    onAddImage: (src: string, name: string) => {
      void getController()?.addImageFromUrl(src, { name });
      setMobileSheet('none');
    },
    onReplaceAvatar: (src: string, name: string) => {
      void getController()?.addImageFromUrl(src, { name, replaceSlot: 'avatar-slot' });
      setMobileSheet('none');
    },
    onReplaceMemeImage: (src: string, name: string) => {
      void getController()?.addImageFromUrl(src, { name, replaceSlot: 'meme-image' });
      setMobileSheet('none');
    },
    onAddStickerImage: (src: string, name: string) => {
      void getController()?.addImageFromUrl(src, {
        name,
        isPerson: tool === 'people-counter',
        personName: name,
      });
      setMobileSheet('none');
    },
    onAddVectorAsset: (assetId: string) => {
      void getController()?.addVectorAsset(assetId);
      setMobileSheet('none');
    },
    onAddText: (opts: {
      text: string;
      fontSize?: number;
      fontFamily?: string;
      fontWeight?: string | number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }) => {
      getController()?.addText(opts);
      setMobileSheet('none');
    },
    onSetBackground: (bg: Parameters<NonNullable<ReturnType<typeof getController>>['setBackground']>[0]) => {
      getController()?.setBackground(bg);
    },
    currentQrMeta,
    onApplyQr: async (meta: QrMeta) => {
      await getController()?.upsertQrCode(meta);
      setCurrentQrMeta(meta);
      setMobileSheet('none');
    },
    onOpenStickerStudio: handleOpenStickerStudio,
    onPublishSticker: handleRequestPublishSticker,
    roleValues,
    onSetRoleText: (
      role: 'title' | 'subtitle' | 'greeting' | 'sender' | 'recipient' | 'meme-top' | 'meme-bottom',
      value: string
    ) => {
      getController()?.setRoleText(role, value);
      syncRoleMirrors();
    },
    people: state.people,
    onAddPerson: (src: string, name: string) => {
      void getController()?.addImageFromUrl(src, { name, isPerson: true, personName: name });
    },
    onRenamePerson: (id: string, name: string) => getController()?.renamePerson(id, name),
    onRemovePerson: (id: string) => getController()?.removeObjectById(id),
    onSelectPerson: (id: string) => getController()?.selectObjectById(id),
    onAddPersonLabel: (id: string) => getController()?.addPersonNameLabel(id),
  };

  const rightSidebarProps = {
    selected: state.selected,
    layers: state.layers,
    canvasWidth: state.canvasWidth,
    canvasHeight: state.canvasHeight,
    onOpenCanvasSize: () => setSizeModalOpen(true),
    onUpdate: (patch: Record<string, unknown>) => getController()?.updateSelected(patch),
    onUpdateQrFrame: (patch: Partial<QrMeta>) => void getController()?.updateSelectedQrFrame(patch),
    onReorder: (action: 'front' | 'forward' | 'backward' | 'back') =>
      getController()?.reorderSelected(action),
    onDuplicate: () => void getController()?.duplicateSelected(),
    onDelete: () => getController()?.deleteSelected(),
    onSelectLayer: (id: string) => getController()?.selectObjectById(id),
    onToggleVisibility: (id: string) => getController()?.toggleLayerVisibility(id),
    onToggleLock: (id: string) => getController()?.toggleLayerLock(id),
    onSetAllLayersLocked: (locked: boolean) => getController()?.setAllLayersLocked(locked),
    onDeleteLayer: (id: string) => getController()?.removeObjectById(id),
  };

  const lockedLayerCount = state.layers.filter((layer) => layer.locked).length;

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F2ECE3]">
      <TopToolbar
        designName={designName}
        onChangeName={(name) => {
          setDesignName(name);
          scheduleAutosave();
        }}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
        canvasWidth={state.canvasWidth}
        canvasHeight={state.canvasHeight}
        onOpenCanvasSize={() => setSizeModalOpen(true)}
        saveStatus={saveStatus}
        onBack={() => {
          void performSaveRef.current();
          onNavigateHome();
        }}
        onUndo={() => void getController()?.undo()}
        onRedo={() => void getController()?.redo()}
        onSaveNow={() => void performSaveRef.current().then(() => notify(t.editor.saved, 'success'))}
        onNewProject={() => void handleNewProject()}
        onClearCanvas={() => {
          getController()?.clearCanvas();
          notify(
            lang === 'vi'
              ? 'Đã xóa trắng khung vẽ (Ctrl+Z để hoàn tác).'
              : 'Canvas cleared (press Ctrl+Z to undo).',
            'info'
          );
        }}
        onExportJson={handleExportJson}
        onImportJson={(file) => void handleImportJson(file)}
        onPreview={handleOpenPreview}
        onDownload={() => setExportOpen(true)}
        onPublishTemplate={handleOpenPublishTemplate}
        isAdmin={isAdmin}
        isEditingCloudTemplate={Boolean(activeTemplateMeta.isCloud && activeTemplateMeta.id)}
        onNavigateAdmin={
          onNavigateAdmin
            ? () => {
                void performSaveRef.current();
                onNavigateAdmin();
              }
            : undefined
        }
      />

      {/* Mobile & tablet top toolbar (placed below TopToolbar to avoid bottom browser/gesture bar conflicts) */}
      <nav
        aria-label="Mobile editor tools"
        className="relative z-20 flex h-14 shrink-0 items-center border-b border-[#EAE0D2] bg-white lg:hidden"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {EDITOR_TABS.map(({ id, icon: Icon }) => {
            const isActive = mobileSheet === 'left' && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  if (isActive) {
                    setMobileSheet('none');
                  } else {
                    setActiveTab(id);
                    setMobileSheet('left');
                  }
                }}
                className={`flex h-11 min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-medium transition-colors cursor-pointer ${
                  isActive ? 'bg-[#D92D32] text-white' : 'text-[#665E57]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="whitespace-nowrap">{t.editor.tabs[id]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 items-center gap-1 border-l border-[#EAE0D2] bg-[#FFF9F0]/90 px-1.5 shadow-[-6px_0_12px_rgba(37,24,18,0.06)]">
          <button
            type="button"
            aria-pressed={mobileSheet === 'layers'}
            onClick={() => setMobileSheet((prev) => (prev === 'layers' ? 'none' : 'layers'))}
            aria-label={`${t.editor.right.layers} (${state.layers.length})`}
            className={`flex h-11 min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-semibold transition-colors cursor-pointer ${
              mobileSheet === 'layers' ? 'bg-[#D92D32] text-white' : 'text-[#252525]'
            }`}
          >
            <span className="relative inline-flex items-center justify-center">
              <Layers className="h-4 w-4" />
              {lockedLayerCount > 0 && mobileSheet !== 'layers' && (
                <Lock className="ml-0.5 h-2.5 w-2.5 text-[#8A5A00]" aria-hidden="true" />
              )}
            </span>
            <span className="whitespace-nowrap tabular-nums">
              {t.editor.right.layers}
              {state.layers.length > 0 ? ` (${state.layers.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={mobileSheet === 'properties'}
            onClick={() => setMobileSheet((prev) => (prev === 'properties' ? 'none' : 'properties'))}
            className={`flex h-11 min-w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-medium transition-colors cursor-pointer ${
              mobileSheet === 'properties' ? 'bg-[#D92D32] text-white' : 'text-[#665E57]'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span className="whitespace-nowrap">{t.editor.right.properties}</span>
          </button>
        </div>
      </nav>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop left sidebar */}
        <div className="hidden h-full lg:flex">
          <LeftSidebar {...leftSidebarProps} />
        </div>

        {/* Center canvas workspace */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {isAdmin && fulfillRequest && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0DCC7] bg-[#FFF4E8] px-3 py-1.5 text-xs text-[#2B211E]">
              <div className="flex min-w-0 items-center gap-1.5">
                <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#D92D32]" />
                <span className="truncate font-semibold">
                  {lang === 'vi' ? 'Yêu cầu AI:' : 'AI request:'} {fulfillRequest.title}
                </span>
                <span className="hidden text-[#6E5D55] sm:inline">
                  · {fulfillRequest.authorName}
                  {fulfillRequest.aspectRatio ? ` · ${fulfillRequest.aspectRatio}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 bg-white px-2 text-[11px]"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(fulfillRequest.prompt)
                      .then(() => {
                        setCopiedPrompt(true);
                        window.setTimeout(() => setCopiedPrompt(false), 1500);
                      })
                      .catch(() => {});
                  }}
                >
                  {copiedPrompt ? (
                    <Check className="h-3 w-3 text-emerald-700" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedPrompt
                    ? lang === 'vi'
                      ? 'Đã chép'
                      : 'Copied'
                    : lang === 'vi'
                      ? 'Chép prompt'
                      : 'Copy prompt'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => setRequestDetailOpen(true)}
                >
                  <Eye className="h-3 w-3" />
                  {lang === 'vi'
                    ? `Xem${fulfillRequest.referenceImages.length > 0 ? ` (${fulfillRequest.referenceImages.length} ảnh)` : ''}`
                    : 'Details'}
                </Button>
                <button
                  type="button"
                  onClick={() => setFulfillRequest(null)}
                  aria-label="Dismiss AI request banner"
                  className="rounded p-1 text-[#6E5D55] hover:bg-white hover:text-[#2B211E] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          <main
            ref={viewportRef}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => void handleDropOnCanvas(e)}
            className="workspace-grid flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 pt-14 pb-16 sm:p-8 sm:pt-14 sm:pb-16 lg:pt-8"
          >
            <div className="relative rounded-sm bg-white shadow-[0_14px_40px_rgba(37,24,18,0.16)]">
              <canvas ref={canvasElRef} />
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#FFF9F0]/90">
                  <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
                </div>
              )}
            </div>
          </main>

          {/* Mobile & tablet 1-tap quick lock bar when an object is selected */}
          {state.selected && (
            <div className="absolute right-2.5 top-2.5 z-20 flex max-w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-xl border border-[#EAE0D2] bg-white/95 py-1 pl-3 pr-1 shadow-md backdrop-blur-xs lg:hidden">
              <span className="max-w-[140px] truncate text-xs font-medium text-[#252525]">
                {state.selected.name}
              </span>
              <div className="h-4 w-px shrink-0 bg-[#EAE0D2]" />
              <button
                type="button"
                onClick={() => state.selected && getController()?.toggleLayerLock(state.selected.id)}
                aria-label={state.selected.locked ? t.editor.right.unlock : t.editor.right.lock}
                aria-pressed={state.selected.locked}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  state.selected.locked
                    ? 'bg-[#FFF1CC] text-[#7A4F00]'
                    : 'text-[#252525] hover:bg-[#FFF9F0]'
                }`}
              >
                {state.selected.locked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                <span>{state.selected.locked ? t.editor.right.unlock : t.editor.right.lock}</span>
              </button>
            </div>
          )}

          {/* Centered zoom bar anchored inside the canvas workspace */}
          <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-[#EAE0D2] bg-white/95 px-2 py-1 shadow-md backdrop-blur-xs">
            <Button
              size="iconSm"
              variant="ghost"
              onClick={() => getController()?.setZoom(state.zoom - 0.1)}
              aria-label={t.editor.zoomOut}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-[46px] text-center text-xs font-medium tabular-nums text-[#252525]">
              {Math.round(state.zoom * 100)}%
            </span>
            <Button
              size="iconSm"
              variant="ghost"
              onClick={() => getController()?.setZoom(state.zoom + 0.1)}
              aria-label={t.editor.zoomIn}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <div className="mx-0.5 h-4 w-px bg-[#EAE0D2]" />
            <Button
              size="iconSm"
              variant="ghost"
              onClick={fitCanvas}
              title={t.editor.fitScreen}
              aria-label={t.editor.fitScreen}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setSizeModalOpen(true)}
              title={t.editor.canvasSize.button}
              className="hidden rounded-md px-1.5 py-0.5 text-[11px] tabular-nums text-[#665E57] whitespace-nowrap transition-colors hover:bg-[#FFF9F0] hover:text-[#252525] cursor-pointer sm:inline"
            >
              {formatAspectRatio(state.canvasWidth, state.canvasHeight)} · {state.canvasWidth} × {state.canvasHeight}
            </button>
          </div>
        </div>

        {/* Desktop right sidebar */}
        <div className="hidden h-full lg:flex">
          <RightSidebar {...rightSidebarProps} />
        </div>

        {/* Mobile & tablet top drawer (keeps top toolbar clickable for instant 1-tap switching) */}
        {mobileSheet !== 'none' && (
          <div className="absolute inset-0 z-30 flex flex-col justify-start bg-[#252525]/35 lg:hidden">
            <div className="flex max-h-[72%] flex-col overflow-hidden rounded-b-2xl border-b border-[#EAE0D2] bg-white shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE0D2] px-4 py-2">
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="truncate text-sm font-semibold text-[#252525]">
                    {mobileSheet === 'left'
                      ? t.editor.tabs[activeTab]
                      : mobileSheet === 'layers'
                        ? `${t.editor.right.layers} (${state.layers.length})`
                        : t.editor.right.properties}
                  </span>
                  {mobileSheet === 'layers' && lockedLayerCount > 0 && (
                    <span className="shrink-0 text-xs tabular-nums text-[#8A5A00]">
                      · {lockedLayerCount} {t.editor.right.locked}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheet('none')}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#665E57] hover:bg-[#FFF9F0] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="editor-scroll flex-1 overflow-y-auto">
                {mobileSheet === 'left' ? (
                  <LeftSidebar {...leftSidebarProps} contentOnly />
                ) : mobileSheet === 'layers' ? (
                  <RightSidebar
                    {...rightSidebarProps}
                    embedded
                    activeTab="layers"
                    hideTabsHeader
                  />
                ) : (
                  <RightSidebar
                    {...rightSidebarProps}
                    embedded
                    activeTab="properties"
                    hideTabsHeader
                  />
                )}
              </div>
            </div>
            <div className="flex-1" onClick={() => setMobileSheet('none')} />
          </div>
        )}
      </div>

      {/* Modals */}
      <StickerStudioModal
        open={stickerStudioOpen}
        onOpenChange={setStickerStudioOpen}
        initialImageUrl={stickerInitialSrc}
        initialName={stickerInitialName}
        onInsertSticker={(stk) => void handleInsertSticker(stk)}
        onPublishSticker={handleRequestPublishSticker}
      />

      <PublishStickerModal
        open={publishStickerOpen}
        onOpenChange={setPublishStickerOpen}
        sticker={publishStickerDraft}
      />

      <PublishTemplateModal
        open={publishTemplateOpen}
        onOpenChange={setPublishTemplateOpen}
        defaultCategory={tool}
        defaultName={designName}
        defaultAuthorName={activeTemplateMeta.authorName}
        defaultSource={activeTemplateMeta.source}
        existingTemplate={
          activeTemplateMeta.isCloud && activeTemplateMeta.id
            ? {
                id: activeTemplateMeta.id,
                nameEn: activeTemplateMeta.nameEn,
                status: activeTemplateMeta.status,
                featured: activeTemplateMeta.featured,
                trending: activeTemplateMeta.trending,
              }
            : null
        }
        canvasWidth={state.canvasWidth}
        canvasHeight={state.canvasHeight}
        thumbnailUrl={publishTemplateThumb}
        getFabricJson={() => getController()?.toProjectJson() ?? null}
        onSaved={(saved) => {
          setTemplateId(saved.id);
          setDesignName(lang === 'vi' ? saved.name : saved.nameEn);
          setActiveTemplateMeta({
            id: saved.id,
            isCloud: true,
            nameEn: saved.nameEn,
            authorName: saved.authorName,
            source: saved.source,
            status: saved.status,
            featured: saved.featured,
            trending: saved.trending,
          });
          if (isAdmin && fulfillRequest && saved.status === 'approved') {
            const target = fulfillRequest;
            setFulfillRequest(null);
            void updateAiRequestAdmin(
              target.id,
              { status: 'completed', resultTemplateId: saved.id },
              { kind: 'template', title: target.title, category: saved.category }
            )
              .then(() => {
                notify(
                  lang === 'vi'
                    ? 'Đã tự động hoàn thành yêu cầu AI và gắn mẫu này cho người dùng!'
                    : 'AI request marked completed and linked to this template!',
                  'success'
                );
              })
              .catch(() => {
                notify(
                  lang === 'vi'
                    ? 'Đã lưu mẫu, nhưng chưa gắn được vào yêu cầu AI. Hãy gắn thủ công trong trang Quản trị.'
                    : 'Template saved, but failed to link the AI request. Link it in Admin.',
                  'error'
                );
              });
          }
        }}
      />

      {/* Admin AI request reference detail dialog */}
      <Dialog open={requestDetailOpen && Boolean(fulfillRequest)} onOpenChange={setRequestDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{fulfillRequest?.title}</DialogTitle>
          </DialogHeader>
          {fulfillRequest && (
            <div className="max-h-[76vh] space-y-4 overflow-y-auto p-6 editor-scroll">
              <p className="text-xs text-[#6E5D55]">
                {fulfillRequest.authorName}
                {fulfillRequest.aspectRatio ? ` · ${fulfillRequest.aspectRatio}` : ''}
                {fulfillRequest.styles.length > 0 ? ` · ${fulfillRequest.styles.join(', ')}` : ''}
              </p>
              <div className="rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3">
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#2B211E]">
                  {fulfillRequest.prompt}
                </p>
              </div>
              {fulfillRequest.userNote && (
                <p className="text-xs text-[#6E5D55]">
                  <span className="font-semibold text-[#2B211E]">
                    {lang === 'vi' ? 'Ghi chú: ' : 'Note: '}
                  </span>
                  {fulfillRequest.userNote}
                </p>
              )}
              {fulfillRequest.referenceImages.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#2B211E]">
                    {lang === 'vi' ? 'Ảnh đi kèm' : 'Attached images'}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {fulfillRequest.referenceImages.map((src, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col overflow-hidden rounded-xl border border-[#EAE0D2] bg-white"
                      >
                        <div className="flex aspect-square items-center justify-center bg-[#FFF2E4] p-2">
                          <img
                            src={src}
                            alt={`Ref ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full rounded object-contain"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void getController()?.addImageFromUrl(src, {
                              name: `${fulfillRequest.title}-${idx + 1}`,
                            });
                            setRequestDetailOpen(false);
                          }}
                          className="border-t border-[#EAE0D2] px-2 py-1.5 text-xs font-semibold text-[#9F1D25] hover:bg-[#FFF9F0] cursor-pointer"
                        >
                          {lang === 'vi' ? 'Chèn vào khung vẽ' : 'Insert to canvas'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRequestDetailOpen(false)}>
                  {lang === 'vi' ? 'Đóng' : 'Close'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ExportModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        designName={designName}
        canvasWidth={state.canvasWidth}
        canvasHeight={state.canvasHeight}
        hasQr={state.hasQr}
        onRenderExport={handleRenderExport}
      />

      <PreviewModal
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        imageUrl={previewUrl}
        designName={designName}
        onOpenExport={() => setExportOpen(true)}
      />

      <CanvasSizeModal
        open={sizeModalOpen}
        onOpenChange={setSizeModalOpen}
        canvasWidth={state.canvasWidth}
        canvasHeight={state.canvasHeight}
        activePresetId={activeSizePresetId}
        onApplySize={handleApplyCanvasSize}
      />
    </div>
  );
}
