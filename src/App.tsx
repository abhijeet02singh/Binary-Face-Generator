/**
 * BinaryFace Studio — application shell with path-based routing.
 *
 * Routes:
 *   /                          — Studio (default)
 *   /binary                    — Binary Portrait Studio
 *   /color-ascii               — Color ASCII Studio
 *   /artwork/:id               — Artwork detail page
 *   /embed/:id                 — Embed view for iframes
 *
 * Uses native History API (`pathname` + `popstate`) — no external router
 * dependency — matching the backend canonical URLs (`/artwork/:id`, `/embed/:id`).
 */

import { useCallback, useEffect, useState } from 'react';
import { Header, StudioModule } from './components/Header';
import { BinaryStudio } from './components/BinaryStudio';
import { ColorAsciiStudio } from './components/ColorAsciiStudio/ColorAsciiStudio';
import { ArtworkPage } from './pages/ArtworkPage';
import { EmbedPage } from './pages/EmbedPage';

export type Route =
  | { type: 'studio'; module: StudioModule; resetKey: number }
  | { type: 'artwork'; id: string }
  | { type: 'embed'; id: string };

export function parseRoute(pathname = window.location.pathname, hash = window.location.hash): Route {
  // Support canonical path-based routes, with hash fallback for legacy links
  const raw = pathname && pathname !== '/' ? pathname : hash.startsWith('#') ? hash.slice(1) : '/';
  const parts = raw.split('/').filter(Boolean);

  if (parts[0] === 'artwork' && parts[1]) {
    return { type: 'artwork', id: parts[1] };
  }
  if (parts[0] === 'embed' && parts[1]) {
    return { type: 'embed', id: parts[1] };
  }
  const module = (parts[0] as StudioModule) || 'binary';
  return {
    type: 'studio',
    module: ['binary', 'color-ascii'].includes(module) ? module : 'binary',
    resetKey: 0,
  };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [resetKey, setResetKey] = useState(0);

  // Listen for browser back/forward navigation and hash changes
  useEffect(() => {
    const onNavigate = () => {
      const newRoute = parseRoute();
      setRoute(newRoute);
      if (newRoute.type === 'studio') {
        setResetKey((k) => k + 1);
      }
    };
    window.addEventListener('popstate', onNavigate);
    window.addEventListener('hashchange', onNavigate);
    return () => {
      window.removeEventListener('popstate', onNavigate);
      window.removeEventListener('hashchange', onNavigate);
    };
  }, []);

  const handleResetAll = useCallback(() => {
    setResetKey((k) => k + 1);
  }, []);

  const navigateToStudio = useCallback((module: StudioModule) => {
    const nextPath = module === 'binary' ? '/' : `/${module}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute({ type: 'studio', module, resetKey: 0 });
  }, []);

  switch (route.type) {
    case 'artwork':
      return <ArtworkPage id={route.id} />;

    case 'embed':
      return <EmbedPage id={route.id} />;

    case 'studio':
    default:
      return (
        <div className="flex min-h-screen flex-col bg-[#0a0b0e] text-zinc-200">
          <Header
            activeTab={route.module}
            onTabChange={navigateToStudio}
            onResetAll={handleResetAll}
          />

          {route.module === 'binary' ? (
            <BinaryStudio key={`binary-${route.resetKey ?? resetKey}`} />
          ) : (
            <ColorAsciiStudio key={`color-ascii-${route.resetKey ?? resetKey}`} />
          )}
        </div>
      );
  }
}
