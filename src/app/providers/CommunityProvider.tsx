import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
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
  catalogAssetToVectorAsset,
  DEFAULT_CATALOG_ASSETS,
  DEFAULT_CATALOG_COLORS,
  getCatalogMeta,
  listActiveCatalogAssets,
  listActiveCatalogColors,
  resolveCatalogAssets,
  resolveCatalogColors,
  type CatalogAssetRecord,
  type CatalogColorRecord,
  type CatalogMeta,
} from '../../core/firebase/catalogService';
import {
  checkIsAdmin,
  getPublicStickerByCode,
  getPublicTemplateById,
  listApprovedStickers,
  listApprovedTemplates,
  publicTemplateToTetTemplate,
  type PublicStickerRecord,
  type PublicTemplateRecord,
} from '../../core/firebase/communityService';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../../core/firebase/firebase';
import { setDynamicVectorAssets } from '../../data/decorations/tetDecorations';
import { ALL_TEMPLATES, getTemplateById } from '../../data/templates';
import type { TetTemplate, VectorAsset } from '../../types';

interface CommunityContextValue {
  authReady: boolean;
  checkingAdmin: boolean;
  user: User | null;
  isAdmin: boolean;
  signingIn: boolean;
  signInAdmin: () => Promise<void>;
  signOutAdmin: () => Promise<void>;
  approvedStickers: PublicStickerRecord[];
  approvedTemplateRecords: PublicTemplateRecord[];
  approvedTemplates: TetTemplate[];
  allTemplates: TetTemplate[];
  loadingCommunity: boolean;
  refreshCommunity: () => Promise<void>;
  findTemplateById: (id: string) => Promise<TetTemplate | undefined>;
  fetchStickerByCode: (code: string) => Promise<PublicStickerRecord | null>;
  catalogMeta: CatalogMeta;
  catalogColors: CatalogColorRecord[];
  catalogAssets: CatalogAssetRecord[];
  catalogStickers: VectorAsset[];
  catalogDecorations: VectorAsset[];
  solidBackgroundColors: CatalogColorRecord[];
  gradientBackgroundColors: CatalogColorRecord[];
  swatchColors: CatalogColorRecord[];
  qrBorderColors: CatalogColorRecord[];
  catalogVersion: number;
  loadingCatalog: boolean;
  refreshCatalog: () => Promise<void>;
}

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [approvedStickers, setApprovedStickers] = useState<PublicStickerRecord[]>([]);
  const [approvedTemplateRecords, setApprovedTemplateRecords] = useState<PublicTemplateRecord[]>(
    []
  );
  const [loadingCommunity, setLoadingCommunity] = useState(true);
  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta>({
    colorsSeeded: false,
    assetsSeeded: false,
    updatedAtMs: 0,
  });
  const [catalogColors, setCatalogColors] = useState<CatalogColorRecord[]>(DEFAULT_CATALOG_COLORS);
  const [catalogAssets, setCatalogAssets] = useState<CatalogAssetRecord[]>(DEFAULT_CATALOG_ASSETS);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Subscribe to Firebase Auth readiness and verify admin status without flashing access-denied
  useEffect(() => {
    let active = true;
    let seq = 0;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      const currentSeq = ++seq;
      if (!active) return;
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setCheckingAdmin(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ) {
        setIsAdmin(true);
        setCheckingAdmin(false);
        setAuthReady(true);
        return;
      }

      setCheckingAdmin(true);
      try {
        const ok = await checkIsAdmin(nextUser.uid, nextUser.email, nextUser.emailVerified);
        if (active && seq === currentSeq) setIsAdmin(ok);
      } catch {
        if (active && seq === currentSeq) setIsAdmin(false);
      } finally {
        if (active && seq === currentSeq) {
          setCheckingAdmin(false);
          setAuthReady(true);
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const refreshCommunity = useCallback(async () => {
    setLoadingCommunity(true);
    try {
      const [stickers, templates] = await Promise.all([
        listApprovedStickers(80).catch((err) => {
          console.error('Failed to load approved stickers:', err);
          return [] as PublicStickerRecord[];
        }),
        listApprovedTemplates(80).catch((err) => {
          console.error('Failed to load approved templates:', err);
          return [] as PublicTemplateRecord[];
        }),
      ]);
      setApprovedStickers(stickers);
      setApprovedTemplateRecords(templates);
    } finally {
      setLoadingCommunity(false);
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [meta, colors, assets] = await Promise.all([
        getCatalogMeta().catch((err) => {
          console.error('Failed to load catalog meta:', err);
          return { colorsSeeded: false, assetsSeeded: false, updatedAtMs: 0 } as CatalogMeta;
        }),
        listActiveCatalogColors(200).catch((err) => {
          console.error('Failed to load catalog colors:', err);
          return null;
        }),
        listActiveCatalogAssets(200).catch((err) => {
          console.error('Failed to load catalog assets:', err);
          return null;
        }),
      ]);
      setCatalogMeta(meta);
      if (colors !== null) {
        setCatalogColors(resolveCatalogColors(colors, meta));
      }
      if (assets !== null) {
        const resolved = resolveCatalogAssets(assets, meta);
        setCatalogAssets(resolved);
        setDynamicVectorAssets(resolved.map(catalogAssetToVectorAsset));
        setCatalogVersion((v) => v + 1);
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  // Load approved community items and studio catalog once auth SDK finishes initializing
  useEffect(() => {
    if (!authReady) return;
    void refreshCommunity();
    void refreshCatalog();
  }, [authReady, refreshCommunity, refreshCatalog]);

  const signInAdmin = useCallback(async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    await signOut(auth);
  }, []);

  const approvedTemplates = useMemo(
    () => approvedTemplateRecords.map(publicTemplateToTetTemplate),
    [approvedTemplateRecords]
  );

  const allTemplates = useMemo(
    () => [...approvedTemplates, ...ALL_TEMPLATES],
    [approvedTemplates]
  );

  const findTemplateById = useCallback(
    async (id: string): Promise<TetTemplate | undefined> => {
      const builtIn = getTemplateById(id);
      if (builtIn) return builtIn;
      const cached = approvedTemplates.find((tpl) => tpl.id === id);
      if (cached) return cached;
      // Supports direct URL links and Admin opening pending/rejected templates from moderation
      try {
        const remote = await getPublicTemplateById(id);
        return remote ? publicTemplateToTetTemplate(remote) : undefined;
      } catch {
        return undefined;
      }
    },
    [approvedTemplates]
  );

  const fetchStickerByCode = useCallback(async (code: string) => {
    return getPublicStickerByCode(code);
  }, []);

  const catalogStickers = useMemo(
    () =>
      catalogAssets
        .filter((a) => a.kind === 'sticker')
        .map(catalogAssetToVectorAsset),
    [catalogAssets]
  );

  const catalogDecorations = useMemo(
    () =>
      catalogAssets
        .filter((a) => a.kind === 'decoration')
        .map(catalogAssetToVectorAsset),
    [catalogAssets]
  );

  const solidBackgroundColors = useMemo(
    () => catalogColors.filter((c) => c.kind === 'solid' && c.hex && c.scopes.includes('background')),
    [catalogColors]
  );

  const gradientBackgroundColors = useMemo(
    () => catalogColors.filter((c) => c.kind === 'gradient' && c.stops && c.stops.length >= 2),
    [catalogColors]
  );

  const swatchColors = useMemo(
    () => catalogColors.filter((c) => c.kind === 'solid' && c.hex && c.scopes.includes('swatch')),
    [catalogColors]
  );

  const qrBorderColors = useMemo(
    () => catalogColors.filter((c) => c.kind === 'solid' && c.hex && c.scopes.includes('qr-border')),
    [catalogColors]
  );

  const value = useMemo<CommunityContextValue>(
    () => ({
      authReady,
      checkingAdmin,
      user,
      isAdmin,
      signingIn,
      signInAdmin,
      signOutAdmin,
      approvedStickers,
      approvedTemplateRecords,
      approvedTemplates,
      allTemplates,
      loadingCommunity,
      refreshCommunity,
      findTemplateById,
      fetchStickerByCode,
      catalogMeta,
      catalogColors,
      catalogAssets,
      catalogStickers,
      catalogDecorations,
      solidBackgroundColors,
      gradientBackgroundColors,
      swatchColors,
      qrBorderColors,
      catalogVersion,
      loadingCatalog,
      refreshCatalog,
    }),
    [
      authReady,
      checkingAdmin,
      user,
      isAdmin,
      signingIn,
      signInAdmin,
      signOutAdmin,
      approvedStickers,
      approvedTemplateRecords,
      approvedTemplates,
      allTemplates,
      loadingCommunity,
      refreshCommunity,
      findTemplateById,
      fetchStickerByCode,
      catalogMeta,
      catalogColors,
      catalogAssets,
      catalogStickers,
      catalogDecorations,
      solidBackgroundColors,
      gradientBackgroundColors,
      swatchColors,
      qrBorderColors,
      catalogVersion,
      loadingCatalog,
      refreshCatalog,
    ]
  );

  return <CommunityContext.Provider value={value}>{children}</CommunityContext.Provider>;
}

export function useCommunity() {
  const ctx = useContext(CommunityContext);
  if (!ctx) throw new Error('useCommunity must be used within CommunityProvider');
  return ctx;
}
