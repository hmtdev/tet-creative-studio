import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { AboutPage } from '../components/homepage/AboutPage';
import { HomePage } from '../components/homepage/HomePage';
import { ErrorBoundary } from '../components/layout/ErrorBoundary';
import { Footer } from '../components/layout/Footer';
import { Header } from '../components/layout/Header';
import { TemplatesPage } from '../components/templates/TemplatesPage';
import { CommunityProvider } from './providers/CommunityProvider';
import { I18nProvider } from './providers/I18nProvider';
import { SessionAssetsProvider } from './providers/SessionAssetsProvider';
import { ToastProvider } from './providers/ToastProvider';
import { useAppRoute } from './routes';

const EditorWorkspace = lazy(() =>
  import('../components/editor/EditorWorkspace').then((m) => ({
    default: m.EditorWorkspace,
  }))
);

const AdminPage = lazy(() =>
  import('../components/admin/AdminPage').then((m) => ({
    default: m.AdminPage,
  }))
);

const AiRequestPage = lazy(() =>
  import('../components/community/AiRequestPage').then((m) => ({
    default: m.AiRequestPage,
  }))
);

const CommunityPage = lazy(() =>
  import('../components/community/CommunityPage').then((m) => ({
    default: m.CommunityPage,
  }))
);

function AppShell() {
  const { route, navigate } = useAppRoute();

  if (route.page === 'editor') {
    return (
      <Suspense
        fallback={
          <div className="flex h-[100dvh] items-center justify-center bg-[#FFF9F0]">
            <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
          </div>
        }
      >
        <EditorWorkspace
          key={`${route.tool}-${route.templateId ?? ''}-${route.projectId ?? ''}-${route.requestId ?? ''}`}
          tool={route.tool}
          initialTemplateId={route.templateId}
          initialProjectId={route.projectId}
          initialRequestId={route.requestId}
          onNavigateHome={() => navigate({ page: 'home' })}
          onNavigateAdmin={() => navigate({ page: 'admin' })}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFBF4]">
      <Header currentPage={route.page} onNavigate={navigate} />
      <main className="flex-1">
        {route.page === 'home' && <HomePage onNavigate={navigate} />}
        {route.page === 'templates' && (
          <TemplatesPage initialCategory={route.category} onNavigate={navigate} />
        )}
        {route.page === 'community' && (
          <Suspense
            fallback={
              <div className="flex min-h-[70vh] items-center justify-center bg-[#FFFBF4]">
                <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
              </div>
            }
          >
            <CommunityPage onNavigate={navigate} />
          </Suspense>
        )}
        {route.page === 'ai-request' && (
          <Suspense
            fallback={
              <div className="flex min-h-[70vh] items-center justify-center bg-[#FFFBF4]">
                <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
              </div>
            }
          >
            <AiRequestPage onNavigate={navigate} />
          </Suspense>
        )}
        {route.page === 'about' && <AboutPage onNavigate={navigate} />}
        {route.page === 'admin' && (
          <Suspense
            fallback={
              <div className="flex min-h-[70vh] items-center justify-center bg-[#FFFBF4]">
                <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
              </div>
            }
          >
            <AdminPage onNavigate={navigate} />
          </Suspense>
        )}
      </main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <ToastProvider>
          <CommunityProvider>
            <SessionAssetsProvider>
              <AppShell />
            </SessionAssetsProvider>
          </CommunityProvider>
        </ToastProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
