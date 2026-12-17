import { useCallback, useEffect, useState } from 'react';
import type { ToolCategory } from '../types';

export type AppRoute =
  | { page: 'home' }
  | { page: 'templates'; category?: ToolCategory }
  | { page: 'community' }
  | { page: 'ai-request' }
  | { page: 'about' }
  | { page: 'admin' }
  | {
      page: 'editor';
      tool: ToolCategory;
      templateId?: string;
      projectId?: string;
      requestId?: string;
    };

const VALID_TOOLS: ToolCategory[] = [
  'avatar',
  'qr-lixi',
  'people-counter',
  'greeting-card',
  'meme',
];

function isTool(val: string | undefined): val is ToolCategory {
  return Boolean(val && VALID_TOOLS.includes(val as ToolCategory));
}

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart || '');

  if (segments[0] === 'templates') {
    const cat = params.get('category') ?? undefined;
    return { page: 'templates', category: isTool(cat) ? cat : undefined };
  }
  if (segments[0] === 'community' || segments[0] === 'cominuty') {
    return { page: 'community' };
  }
  if (segments[0] === 'ai-request' || segments[0] === 'ai-studio') {
    return { page: 'ai-request' };
  }
  if (segments[0] === 'about') {
    return { page: 'about' };
  }
  if (segments[0] === 'admin') {
    return { page: 'admin' };
  }
  if (segments[0] === 'editor' && isTool(segments[1])) {
    return {
      page: 'editor',
      tool: segments[1],
      templateId: params.get('template') ?? undefined,
      projectId: params.get('project') ?? undefined,
      requestId: params.get('request') ?? undefined,
    };
  }
  return { page: 'home' };
}

export function buildHash(route: AppRoute): string {
  if (route.page === 'home') return '#/';
  if (route.page === 'community') return '#/community';
  if (route.page === 'ai-request') return '#/ai-studio';
  if (route.page === 'about') return '#/about';
  if (route.page === 'admin') return '#/admin';
  if (route.page === 'templates') {
    return route.category ? `#/templates?category=${route.category}` : '#/templates';
  }
  const params = new URLSearchParams();
  if (route.templateId) params.set('template', route.templateId);
  if (route.projectId) params.set('project', route.projectId);
  if (route.requestId) params.set('request', route.requestId);
  const qs = params.toString();
  return `#/editor/${route.tool}${qs ? `?${qs}` : ''}`;
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const nextHash = buildHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  return { route, navigate };
}
