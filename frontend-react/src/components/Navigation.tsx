import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api from '../api';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { useGame } from '../contexts/GameContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { queryKeys } from '../queryKeys';
import { normalizeTickerItems } from '../utils/tickerUtils';
import { StatBadge, NeonButton, XPBar } from './ui';
import HudModal from './ui/HudModal';
import Spinner from './ui/Spinner';
import styles from './Navigation.module.css';

export default function Navigation(): JSX.Element {
  const { user, logout } = useAuth();
  const { avatar, currentLevel, currentXP, sentinelTier } = useGame();
  const { lowFx, setLowFx } = useAccessibility();
  const queryClient = useQueryClient();
  const userId = String(user?.user_id ?? user?.id ?? '');
  const location = useLocation();
  const tierRoman = sentinelTier?.tier === 3 ? 'III' : sentinelTier?.tier === 2 ? 'II' : 'I';
  const sentinelOnline = true;
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileMenuOpen(false);
  };

  const hasLevelData = typeof currentLevel === 'number' && Number.isFinite(currentLevel);
  const hasCurrentXPData = typeof currentXP === 'number' && Number.isFinite(currentXP);
  const userLevel = hasLevelData ? currentLevel : null;
  const cumulativeNextLevelXP = userLevel != null ? userLevel * 100 : 100;

  const navItems = [
    { path: '/', label: 'HUB' },
    { path: '/open-world', label: 'OPEN WORLD' },
    { path: '/companion', label: 'SENTINEL' },
    { path: '/analytics', label: 'ANALYTICS' },
    { path: '/customise', label: 'AVATAR' },
  ];

  const isAdmin = user?.role === 'admin';
  const isNavItemActive = (path: string): boolean => {
    const currentPath = location.pathname;
    
    if (path === '/') {
      // Dashboard should be active on / or /play/... routes
      return currentPath === '/' || currentPath.startsWith('/play/');
    }
    
    // For other routes, exact match or starts with path (for subroutes)
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  return (
    <>
      <nav className={styles.nav} aria-label="Main navigation">
        <a href="#main-content" className={styles.skipLink}>
          Skip to content
        </a>

        <Link to="/" className={styles.logo} aria-label="Cyber Hunter home">
          <Spinner size={18} className={styles.logoSpinner} decorative={true} />
          <span className={`${styles.logoText} glitch-text`} data-text="CYBER_HUNTER">CYBER_HUNTER</span>
        </Link>

        <div className={styles.links}>
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`${styles.navLink} ${isNavItemActive(item.path) ? styles.navLinkActive : ''}`}
              aria-current={isNavItemActive(item.path) ? 'page' : undefined}
              onMouseEnter={() => {
                if (item.path === '/') {
                  queryClient.prefetchQuery({
                    queryKey: ['scenarios'],
                    queryFn: () => api.get('/api/scenarios')
                  });
                  queryClient.prefetchQuery({
                    queryKey: queryKeys.ticker(userId || 'me'),
                    queryFn: async () => {
                      const res = await api.get<unknown>('/api/analytics/ticker');
                      return normalizeTickerItems(res);
                    }
                  });
                } else if (item.path === '/companion') {
                  if (!userId) return;
                  queryClient.prefetchQuery({
                    queryKey: ['aiCompanion', userId],
                    queryFn: () => api.get('/api/ai-companion/me')
                  });
                  queryClient.prefetchQuery({
                    queryKey: ['companionStats', userId],
                    queryFn: () => api.get('/api/ai-companion/me/stats')
                  });
                } else if (item.path === '/customise') {
                  if (!userId) return;
                  queryClient.prefetchQuery({
                    queryKey: ['avatar', userId],
                    queryFn: () => api.get('/api/avatars/me')
                  });
                  queryClient.prefetchQuery({
                    queryKey: queryKeys.items(userId || 'me'),
                    queryFn: () => api.get('/api/items')
                  });
                }
              }}
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              to="/admin"
              className={`${styles.navLink} ${styles.navLinkAdmin} ${location.pathname === '/admin' ? styles.navLinkActive : ''}`}
              aria-current={location.pathname === '/admin' ? 'page' : undefined}
            >
              ADMIN
            </Link>
          )}
        </div>

        <div className={styles.status}>
          <span
            className={sentinelOnline ? styles.sentinelPill : styles.sentinelPillOffline}
            title={`Sentinel Tier ${tierRoman} · ${sentinelOnline ? 'Online' : 'Offline'}`}
            aria-label={`Sentinel Tier ${tierRoman} ${sentinelOnline ? 'Online' : 'Offline'}`}
            aria-pressed="false"
            tabIndex={0}
            role="button"
            onClick={() => navigate('/companion')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') navigate('/companion'); }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', width: 'auto', whiteSpace: 'nowrap' }}>
              SENTINEL · TIER {tierRoman} · {sentinelOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </span>
          <button
            type="button"
            className={`${styles.lowFxBtn} ${lowFx ? styles.lowFxActive : ''}`}
            onClick={() => setLowFx(!lowFx)}
            title="Toggle visual effects"
            aria-label={lowFx ? 'Disable low FX (enable full visual effects)' : 'Enable low FX (reduce effects)'}
            aria-pressed={lowFx}
          >
            {lowFx ? 'FX LOW' : 'FX'}
          </button>
          <div className={styles.xpGroup}>
            {userLevel != null && hasCurrentXPData ? (
              <>
                <div className={styles.badgeWrap}><StatBadge label="LVL" value={userLevel} /></div>
                <span className={styles.navXpBar} title={`Total XP: ${currentXP} | Level: ${userLevel}`}> 
                  <XPBar
                    current={currentXP}
                    max={cumulativeNextLevelXP}
                    level={userLevel}
                    labelCurrent={currentXP}
                    labelMax={cumulativeNextLevelXP}
                    showLevelLabel={false}
                  />
                </span>
              </>
            ) : (
              <div className={styles.badgeWrap}><StatBadge label="LVL" value="--" /></div>
            )}
            <span className={styles.handle}>
              {(avatar as { name?: string })?.name || user?.username || 'Agent'}
            </span>
          </div>
          <button
            type="button"
            className={styles.logoutBtn}
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
          >
            ⏼
          </button>
          <button
            type="button"
            className={styles.infoIcon}
            aria-label="Platform Info"
            title="Platform Info"
            tabIndex={0}
            onClick={() => setIsInfoModalOpen(true)}
          >
            <span aria-hidden="true">ⓘ</span>
          </button>
        </div>

        <button
          type="button"
          className={styles.hamburger}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
        >
          ☰
        </button>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              className={styles.mobileMenu}
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation menu"
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ type: 'tween', duration: 0.3 }}
            >
              <button
                type="button"
                className={styles.mobileClose}
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                ✕
              </button>
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`${styles.mobileLink} ${isNavItemActive(item.path) ? styles.mobileLinkActive : ''}`}
                  aria-current={isNavItemActive(item.path) ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
              {isAdmin && (
                <Link
                  to="/admin"
                  className={`${styles.mobileLink} ${location.pathname === '/admin' ? styles.mobileLinkActive : ''}`}
                  aria-current={location.pathname === '/admin' ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  ADMIN
                </Link>
              )}
              <div className={styles.mobileInfo}>
                {(avatar as { name?: string })?.name || user?.username || 'Agent'} · LVL {userLevel ?? '--'}
              </div>
              <div className={styles.mobileLogout}>
                <NeonButton variant="cyan" size="sm" onClick={handleLogout}>
                  LOGOUT
                </NeonButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <div className={styles.compactStatus} role="status" aria-label="Session status">
        <div className={styles.compactLeft}>
          <span
            className={sentinelOnline ? styles.compactPill : styles.compactPillOffline}
            title={`Sentinel Tier ${tierRoman} · ${sentinelOnline ? 'Online' : 'Offline'}`}
            style={{ whiteSpace: 'nowrap', cursor: 'pointer' }}
            tabIndex={0}
            role="button"
            onClick={() => navigate('/companion')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') navigate('/companion'); }}
          >
            TIER {tierRoman} · {sentinelOnline ? 'ON' : 'OFF'}
          </span>
        </div>
        <div className={styles.compactRight}>
          <button
            type="button"
            className={`${styles.lowFxBtn} ${lowFx ? styles.lowFxActive : ''}`}
            onClick={() => setLowFx(!lowFx)}
            title="Toggle visual effects"
            aria-label={lowFx ? 'Disable low FX (enable full visual effects)' : 'Enable low FX (reduce effects)'}
            aria-pressed={lowFx}
          >
            {lowFx ? 'FX LOW' : 'FX'}
          </button>
          {userLevel != null && hasCurrentXPData ? (
            <>
              <StatBadge label="LVL" value={userLevel} />
              <div className={styles.compactXp}>
                <span title={`Total XP: ${currentXP} | Level: ${userLevel}`}>
                  <XPBar
                    current={currentXP}
                    max={cumulativeNextLevelXP}
                    level={userLevel}
                    labelCurrent={currentXP}
                    labelMax={cumulativeNextLevelXP}
                    showLevelLabel={false}
                  />
                </span>
              </div>
            </>
          ) : (
            <StatBadge label="LVL" value="--" />
          )}
          <span className={styles.compactHandle}>
            {(avatar as { name?: string })?.name || user?.username || 'Agent'}
          </span>
        </div>
      </div>

      <HudModal isOpen={isInfoModalOpen} title="Platform Info" onClose={() => setIsInfoModalOpen(false)}>
        <div>
          <p><strong>Version:</strong> Cyber Hunter v1.0</p>
          <p>
            Cyber Hunter is an interactive cyber-defense learning platform focused on mission-based
            training, adaptive progression, and practical security decision making.
          </p>
        </div>
      </HudModal>
    </>
  );
}
