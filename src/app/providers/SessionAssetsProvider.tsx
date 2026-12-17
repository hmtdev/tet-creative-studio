import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  deleteProject,
  deleteSessionSticker,
  deleteSessionUpload,
  listProjects,
  listSessionStickers,
  listSessionUploads,
  saveProject,
  saveSessionSticker,
  saveSessionUpload,
} from '../../core/storage/projectStorage';
import type { SavedProject, SessionSticker, SessionUpload } from '../../types';

interface SessionAssetsContextValue {
  uploads: SessionUpload[];
  stickers: SessionSticker[];
  projects: SavedProject[];
  addUpload: (upload: SessionUpload) => Promise<void>;
  removeUpload: (id: string) => Promise<void>;
  addSticker: (sticker: SessionSticker) => Promise<void>;
  removeSticker: (id: string) => Promise<void>;
  upsertProject: (project: SavedProject) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
}

const SessionAssetsContext = createContext<SessionAssetsContextValue | null>(null);

export function SessionAssetsProvider({ children }: { children: ReactNode }) {
  const [uploads, setUploads] = useState<SessionUpload[]>([]);
  const [stickers, setStickers] = useState<SessionSticker[]>([]);
  const [projects, setProjects] = useState<SavedProject[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      listSessionUploads().catch(() => []),
      listSessionStickers().catch(() => []),
      listProjects().catch(() => []),
    ]).then(([u, s, p]) => {
      if (!active) return;
      setUploads(u);
      setStickers(s);
      setProjects(p);
    });
    return () => {
      active = false;
    };
  }, []);

  const addUpload = useCallback(async (upload: SessionUpload) => {
    setUploads((prev) => [upload, ...prev]);
    await saveSessionUpload(upload).catch(() => {});
  }, []);

  const removeUpload = useCallback(async (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
    await deleteSessionUpload(id).catch(() => {});
  }, []);

  const addSticker = useCallback(async (sticker: SessionSticker) => {
    setStickers((prev) => [sticker, ...prev]);
    await saveSessionSticker(sticker).catch(() => {});
  }, []);

  const removeSticker = useCallback(async (id: string) => {
    setStickers((prev) => prev.filter((s) => s.id !== id));
    await deleteSessionSticker(id).catch(() => {});
  }, []);

  const upsertProject = useCallback(async (project: SavedProject) => {
    await saveProject(project);
    setProjects((prev) => {
      const rest = prev.filter((p) => p.id !== project.id);
      return [project, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }, []);

  const removeProject = useCallback(async (id: string) => {
    await deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const refreshProjects = useCallback(async () => {
    const all = await listProjects().catch(() => []);
    setProjects(all);
  }, []);

  return (
    <SessionAssetsContext.Provider
      value={{
        uploads,
        stickers,
        projects,
        addUpload,
        removeUpload,
        addSticker,
        removeSticker,
        upsertProject,
        removeProject,
        refreshProjects,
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
