import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { getOrCreateAnonymousId, getScopedStorageKey } from '../../core/storage/anonymousId';
import { getTranslations } from '../../data/i18n';
import type { Language } from '../../types';

const LEGACY_STORAGE_KEY = 'tet_studio_lang';

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: ReturnType<typeof getTranslations>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // Ensure the device anonymous-id is created synchronously on first visit
  const anonymousId = useMemo(() => getOrCreateAnonymousId(), []);
  const scopedKey = useMemo(() => getScopedStorageKey('lang', anonymousId), [anonymousId]);

  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved =
        localStorage.getItem(scopedKey) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });

  const setLang = (next: Language) => {
    setLangState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem(scopedKey, next);
      localStorage.setItem(LEGACY_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const value = useMemo(
    () => ({ lang, setLang, t: getTranslations(lang) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, scopedKey]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
