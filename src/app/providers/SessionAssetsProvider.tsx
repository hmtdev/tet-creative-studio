import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getOrCreateAnonymousId,
  patchDeviceAiRequest,
  readDeviceProfile,
  upsertDeviceAiRequest,
  upsertDeviceSticker,
  upsertDeviceTemplate,
  writeDeviceProfile,
  type DeviceLocalProfile,
  type LocalSubmittedAiRequest,
  type LocalSubmittedSticker,
  type LocalSubmittedTemplate,
} from '../../core/storage/anonymousId';
import {
  deleteAiTemplateRecord,
  deleteProject,
  deleteSessionSticker,
  deleteSessionUpload,
  initDeviceStorage,
  listAiTemplateRecords,
  listProjects,
  listSessionStickers,
  listSessionUploads,
  saveAiTemplateRecord,
  saveProject,
  saveSessionSticker,
  saveSessionUpload,
  type SavedAiTemplateRecord,
} from '../../core/storage/projectStorage';
import type { SavedProject, SessionSticker, SessionUpload } from '../../types';

interface SessionAssetsContextValue {
  anonymousId: string;
  deviceProfile: DeviceLocalProfile;
  uploads: SessionUpload[];
  stickers: SessionSticker[];
  projects: SavedProject[];
  aiTemplates: SavedAiTemplateRecord[];
  addUpload: (upload: SessionUpload) => Promise<void>;
  removeUpload: (id: string) => Promise<void>;
  addSticker: (sticker: SessionSticker) => Promise<void>;
  removeSticker: (id: string) => Promise<void>;
  addAiTemplate: (record: SavedAiTemplateRecord) => Promise<void>;
  removeAiTemplate: (id: string) => Promise<void>;
  upsertProject: (project: SavedProject) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
  setLastAuthorName: (name: string) => void;
  recordSubmittedSticker: (entry: Omit<LocalSubmittedSticker, 'submittedAt'>) => void;
  recordSubmittedTemplate: (entry: Omit<LocalSubmittedTemplate, 'submittedAt'>) => void;
  recordSubmittedAiRequest: (entry: LocalSubmittedAiRequest) => void;
  syncSubmittedAiRequestStatus: (
    id: string,
    patch: Partial<
      Pick<
        LocalSubmittedAiRequest,
        'status' | 'adminNote' | 'resultTemplateId' | 'resultStickerCode' | 'category' | 'title' | 'updatedAt'
      >
    >
  ) => void;
}

const SessionAssetsContext = createContext<SessionAssetsContextValue | null>(null);

export function SessionAssetsProvider({ children }: { children: ReactNode }) {
  const anonymousId = useMemo(() => getOrCreateAnonymousId(), []);
  const [deviceProfile, setDeviceProfile] = useState<DeviceLocalProfile>(() =>
    readDeviceProfile(anonymousId)
  );
  const [uploads, setUploads] = useState<SessionUpload[]>([]);
  const [stickers, setStickers] = useState<SessionSticker[]>([]);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [aiTemplates, setAiTemplates] = useState<SavedAiTemplateRecord[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await initDeviceStorage(anonymousId).catch(() => {});
      const [u, s, p, a] = await Promise.all([
        listSessionUploads(anonymousId).catch(() => []),
        listSessionStickers(anonymousId).catch(() => []),
        listProjects(anonymousId).catch(() => []),
        listAiTemplateRecords(anonymousId).catch(() => []),
      ]);
      if (!active) return;
      setUploads(u);
      setStickers(s);
      setProjects(p);
      setAiTemplates(a);
    };
    void load();
    return () => {
      active = false;
    };
  }, [anonymousId]);

  const addUpload = useCallback(
    async (upload: SessionUpload) => {
      const scoped: SessionUpload = { ...upload, anonymousId };
      setUploads((prev) => [scoped, ...prev]);
      await saveSessionUpload(scoped).catch(() => {});
    },
    [anonymousId]
  );

  const removeUpload = useCallback(async (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
    await deleteSessionUpload(id).catch(() => {});
  }, []);

  const addSticker = useCallback(
    async (sticker: SessionSticker) => {
      const scoped: SessionSticker = { ...sticker, anonymousId };
      setStickers((prev) => [scoped, ...prev]);
      await saveSessionSticker(scoped).catch(() => {});
    },
    [anonymousId]
  );

  const removeSticker = useCallback(async (id: string) => {
    setStickers((prev) => prev.filter((s) => s.id !== id));
    await deleteSessionSticker(id).catch(() => {});
  }, []);

  const addAiTemplate = useCallback(
    async (record: SavedAiTemplateRecord) => {
      const scoped: SavedAiTemplateRecord = { ...record, anonymousId };
      setAiTemplates((prev) => [scoped, ...prev.filter((item) => item.id !== scoped.id)].slice(0, 24));
      await saveAiTemplateRecord(scoped).catch(() => {});
    },
    [anonymousId]
  );

  const removeAiTemplate = useCallback(async (id: string) => {
    setAiTemplates((prev) => prev.filter((item) => item.id !== id));
    await deleteAiTemplateRecord(id).catch(() => {});
  }, []);

  const upsertProject = useCallback(
    async (project: SavedProject) => {
      const scoped: SavedProject = { ...project, anonymousId };
      await saveProject(scoped);
      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== scoped.id);
        return [scoped, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
      });
    },
    [anonymousId]
  );

  const removeProject = useCallback(async (id: string) => {
    await deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const refreshProjects = useCallback(async () => {
    const all = await listProjects(anonymousId).catch(() => []);
    setProjects(all);
  }, [anonymousId]);

  const setLastAuthorName = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setDeviceProfile((prev) => {
      if (prev.lastAuthorName === trimmed) return prev;
      return writeDeviceProfile({ ...prev, lastAuthorName: trimmed });
    });
  }, []);

  const recordSubmittedSticker = useCallback(
    (entry: Omit<LocalSubmittedSticker, 'submittedAt'>) => {
      setDeviceProfile((prev) => upsertDeviceSticker(prev, entry));
    },
    []
  );

  const recordSubmittedTemplate = useCallback(
    (entry: Omit<LocalSubmittedTemplate, 'submittedAt'>) => {
      setDeviceProfile((prev) => upsertDeviceTemplate(prev, entry));
    },
    []
  );

  const recordSubmittedAiRequest = useCallback((entry: LocalSubmittedAiRequest) => {
    setDeviceProfile((prev) => upsertDeviceAiRequest(prev, entry));
  }, []);

  const syncSubmittedAiRequestStatus = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          LocalSubmittedAiRequest,
          'status' | 'adminNote' | 'resultTemplateId' | 'resultStickerCode' | 'category' | 'title' | 'updatedAt'
        >
      >
    ) => {
      setDeviceProfile((prev) => patchDeviceAiRequest(prev, id, patch));
    },
    []
  );

  return (
    <SessionAssetsContext.Provider
      value={{
        anonymousId,
        deviceProfile,
        uploads,
        stickers,
        projects,
        aiTemplates,
        addUpload,
        removeUpload,
        addSticker,
        removeSticker,
        addAiTemplate,
        removeAiTemplate,
        upsertProject,
        removeProject,
        refreshProjects,
        setLastAuthorName,
        recordSubmittedSticker,
        recordSubmittedTemplate,
        recordSubmittedAiRequest,
        syncSubmittedAiRequestStatus,
      }}
    >
      {children}
    </SessionAssetsContext.Provider>
  );
}

export function useSessionAssets() {
  const ctx = useContext(SessionAssetsContext);
  if (!ctx) throw new Error('useSessionAssets must be used within SessionAssetsProvider');
  return ctx;
}
