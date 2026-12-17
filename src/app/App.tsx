import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { AboutPage } from '../components/homepage/AboutPage';
import { HomePage } from '../components/homepage/HomePage';
import { Footer } from '../components/layout/Footer';
import { Header } from '../components/layout/Header';
import { TemplatesPage } from '../components/templates/TemplatesPage';
import { I18nProvider } from './providers/I18nProvider';
import { SessionAssetsProvider } from './providers/SessionAssetsProvider';
import { ToastProvider } from './providers/ToastProvider';
import { useAppRoute } from './routes';

const EditorWorkspace = lazy(() =>
  import('../components/editor/EditorWorkspace').then((m) => ({
    default: m.EditorWorkspace,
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
          key={`${route.tool}-${route.templateId ?? ''}-${route.projectId ?? ''}`}
          tool={route.tool}
          initialTemplateId={route.templateId}
          initialProjectId={route.projectId}
          onNavigateHome={() => navigate({ page: 'home' })}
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
        {route.page === 'about' && <AboutPage onNavigate={navigate} />}
      </main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <SessionAssetsProvider>
          <AppShell />
        </SessionAssetsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
