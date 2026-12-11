import React, { lazy, Suspense, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { HotkeysProvider } from '@tanstack/react-hotkeys';
import { GameProvider, useGame } from './contexts/GameContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import { ErrorBoundary } from './components/ErrorBoundary';

import Navigation from './components/Navigation';
import MissionLoadingScreen from './components/MissionLoadingScreen';
import { AppTicker, PageTransition, LevelUpOverlay, LootOverlay } from './components/ui';
import './styles/App.css';

const Landing = lazy(() => import('./components/Landing')) as React.LazyExoticComponent<React.ComponentType>;
const Login = lazy(() => import('./components/Auth')) as React.LazyExoticComponent<React.ComponentType>;
const Dashboard = lazy(() => import('./pages/Dashboard')) as React.LazyExoticComponent<React.ComponentType>;
const PlayScenario = lazy(() => import('./pages/PlayScenario')) as React.LazyExoticComponent<React.ComponentType>;
const Customise = lazy(() => import('./pages/Customise')) as React.LazyExoticComponent<React.ComponentType>;
const AICompanion = lazy(() => import('./pages/AICompanion')) as React.LazyExoticComponent<React.ComponentType>;
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage')) as React.LazyExoticComponent<React.ComponentType>;
const Onboarding = lazy(() => import('./components/Onboarding')) as React.LazyExoticComponent<React.ComponentType>;
const AdminDashboard = lazy(() => import('./components/AdminDashboard')) as React.LazyExoticComponent<React.ComponentType>;
const OpenWorldCanvas = lazy(() => import('./components/3d/OpenWorldCanvas')) as React.LazyExoticComponent<React.ComponentType>;

const LoadingFallback = () => (
  <div className="app-loading-fallback">
    {'> LOADING...'}
  </div>
);

function App(): JSX.Element {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AccessibilityProvider>
          <AuthProvider>
            <GameProvider>
              <HotkeysProvider>
                <Router>
                  <ErrorBoundary>
                    <AppContent />
                  </ErrorBoundary>
                </Router>
              </HotkeysProvider>
              <Toaster position="top-right" />
            </GameProvider>
          </AuthProvider>
        </AccessibilityProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

function AppContent(): JSX.Element {
  const MIN_BOOT_LOADING_MS = 1400;
  const { user, loading } = useAuth();
  const {
    onboardingCompleted,
    levelUp,
    dismissLevelUp,
    sentinelTier,
    lootEarned,
    dismissLoot,
  } = useGame();
  const location = useLocation();
  const [bootDelayDone, setBootDelayDone] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [hasBooted, setHasBooted] = useState(false);
  const isOpenWorldRoute = location.pathname === '/open-world';

  // Only show splash on first app boot
  useEffect(() => {
    if (!hasBooted) {
      const targetProgress = loading ? 92 : 100;
      const progressInterval = window.setInterval(() => {
        setBootProgress((prev) => {
          if (prev >= targetProgress) return prev;
          const step = loading
            ? Math.max(1, Math.ceil((targetProgress - prev) / 12))
            : Math.max(2, Math.ceil((targetProgress - prev) / 4));
          return Math.min(targetProgress, prev + step);
        });
      }, 90);
      const timer = window.setTimeout(() => {
        setBootDelayDone(true);
        setHasBooted(true);
      }, MIN_BOOT_LOADING_MS);
      return () => {
        window.clearInterval(progressInterval);
        window.clearTimeout(timer);
      };
    }
  }, [loading, hasBooted]);

  useEffect(() => {
    let cancelled = false;
    const checkBackend = async () => {
      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 2500);
        const response = await fetch('http://127.0.0.1:8000/health', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        window.clearTimeout(timeout);
        if (!cancelled) {
          setBackendStatus(response.ok ? 'online' : 'offline');
        }
      } catch {
        if (!cancelled) {
          setBackendStatus('offline');
        }
      }
    };
    checkBackend();
    const interval = window.setInterval(checkBackend, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  if ((loading || !bootDelayDone) && !hasBooted) {
    return <MissionLoadingScreen isGlobal={true} progress={bootProgress} backendStatus={backendStatus} />;
  }

  if (!user) {
    return (
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    );
  }

  if (!onboardingCompleted && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return (
    <div className="cyber-hunter-app">
      <div className="hud-background" />
      <Navigation />
      <AppTicker />
      <div className={`hud-frame ${isOpenWorldRoute ? 'openworld-layout' : ''}`}>
        <main id="main-content" className={`game-content scanlines ${isOpenWorldRoute ? 'openworld-layout' : ''}`}>
          <div className="hud-scanline-bar" aria-hidden="true" />
          <Suspense fallback={<LoadingFallback />}>
            <PageTransition key={location.pathname}>
              <Routes location={location}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/play/:scenarioId" element={<PlayScenario />} />
                <Route path="/customise" element={<Customise />} />
                <Route path="/companion" element={<AICompanion />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/admin"
                  element={
                    user?.role === 'admin' ? (
                      <AdminDashboard />
                    ) : (
                      <Navigate to="/" replace />
                    )
                  }
                />
                <Route path="/open-world" element={<OpenWorldCanvas />} />
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </PageTransition>
          </Suspense>
        </main>
      </div>

      {levelUp && (
        <LevelUpOverlay
          oldLevel={levelUp.oldLevel}
          newLevel={levelUp.newLevel}
          sentinelTier={sentinelTier}
          onDismiss={dismissLevelUp}
        />
      )}
      {lootEarned && (
        <LootOverlay
          item={lootEarned}
          onClose={dismissLoot}
        />
      )}
    </div>
  );
}

export default App;
