/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api';
import { queryKeys } from '../queryKeys';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { levelFromXP, getSentinelTier, getXPToNextLevel } from '../utils/gameUtils';
import type { Avatar, SentinelTier, LevelUp, LootItem } from '../types';

interface CompanionStats {
  level?: number;
  [key: string]: unknown;
}

interface CompanionData {
  stats?: CompanionStats;
  pending_tier_upgrade?: boolean;
}

interface ItemsResponse {
  items?: unknown[];
}

interface CollectionsResponse {
  collections?: unknown[];
}

interface UserMeResponse {
  game_stats?: { experience_points?: number };
}

export interface GameContextValue {
  avatar: Avatar | null;
  avatarItems: unknown[];
  avatarCollections: unknown[];
  loading: boolean;
  onboardingCompleted: boolean;
  sentinelTier: SentinelTier;
  companionStats: CompanionStats | null;
  pendingTierUpgrade: boolean;
  levelUp: LevelUp | null;
  currentXP: number;
  currentLevel: number;
  xpToNextLevel: number;
  progressInLevel: number;
  dismissLevelUp: () => void;
  markOnboardingComplete: () => void;
  updateAvatar: (updates: Partial<Avatar>) => Promise<Avatar>;
  equipAvatarItem: (slot: string, itemId: string) => Promise<Avatar>;
  reloadGameData: () => Promise<void>;
  updateScenarioProgress: () => Promise<void>;
  lootEarned: LootItem | null;
  setLootEarned: React.Dispatch<React.SetStateAction<LootItem | null>>;
  dismissLoot: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

interface GameProviderProps {
  children: React.ReactNode;
}

export function GameProvider({ children }: GameProviderProps): JSX.Element {
  const [lootEarned, setLootEarned] = useState<LootItem | null>(null);
  const dismissLoot = useCallback(() => setLootEarned(null), []);
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const queryClient = useQueryClient();
  const userId = String(user?.user_id ?? user?.id ?? '');
  const userScopedAvatarKey = userId || 'me';

  // 1. Avatar Data
  const { data: avatar = null, isLoading: loadingAvatar } = useQuery({
    queryKey: queryKeys.avatar(userScopedAvatarKey),
    enabled: !!user,
    queryFn: async () => {
      const data = await api.get<Avatar>('/api/avatars/me');
      if (data?.active_hud_theme_id) {
        setTheme(data.active_hud_theme_id);
      }
      return data;
    }
  });

  // 2. Companion Stats
  const { data: companionData = null, isLoading: loadingCompanion } = useQuery({
    queryKey: queryKeys.companionStats(userScopedAvatarKey),
    enabled: !!user,
    queryFn: () => api.get<CompanionData>('/api/ai-companion/me/stats')
  });

  const companionStats = companionData?.stats ?? null;
  const pendingTierUpgrade = companionData?.pending_tier_upgrade ?? false;
  const compLvl = companionStats?.level ?? 1;
  const sentinelTier = getSentinelTier(compLvl);

  // 3. Fresh user XP
  const { data: freshUser = null, isFetched: freshUserFetched } = useQuery({
    queryKey: queryKeys.userMe(userScopedAvatarKey),
    enabled: !!user,
    queryFn: () => api.get<UserMeResponse>('/api/users/me')
  });

  // 4. Items
  const { data: itemsData = null, isLoading: loadingItems } = useQuery({
    queryKey: queryKeys.items(userScopedAvatarKey),
    enabled: !!user,
    queryFn: () => api.get<ItemsResponse>('/api/items')
  });
  const avatarItems = useMemo(() => itemsData?.items ?? [], [itemsData]);

  // 5. Collections
  const { data: collectionsData = null, isLoading: loadingCollections } = useQuery({
    queryKey: queryKeys.collections(userScopedAvatarKey),
    enabled: !!user,
    queryFn: () => api.get<CollectionsResponse>('/api/items/collections')
  });
  const avatarCollections = useMemo(() => collectionsData?.collections ?? [], [collectionsData]);

  const loading = loadingAvatar || loadingCompanion || loadingItems || loadingCollections;

  const [onboardingOverrideUserId, setOnboardingOverrideUserId] = useState<string | null>(null);
  const [levelUpState, setLevelUpState] = useState<{ userId: string | null; value: LevelUp | null }>({
    userId: null,
    value: null,
  });
  const prevLevelRef = useRef<number | null>(null);
  const levelInitializedRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);

  const xpToUse = freshUser?.game_stats?.experience_points ?? user?.game_stats?.experience_points ?? 0;
  const currentXP = xpToUse;
  const currentLevel = useMemo(() => levelFromXP(currentXP), [currentXP]);
  const xpToNextLevelVal = useMemo(() => getXPToNextLevel(currentXP), [currentXP]);
  const progressInLevel = useMemo(() => currentXP % 100, [currentXP]);
  const onboardingCompleted = (user?.profile?.onboarding_completed === true) || onboardingOverrideUserId === userId;
  const levelUp = levelUpState.userId === userId ? levelUpState.value : null;

  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      lastUserIdRef.current = userId || null;
      prevLevelRef.current = null;
      levelInitializedRef.current = false;
    }
  }, [userId]);

  useEffect(() => {
    if (!currentLevel) return;
    if (user && !freshUserFetched) return;

    if (!levelInitializedRef.current) {
      prevLevelRef.current = currentLevel;
      levelInitializedRef.current = true;
      return;
    }

    if (prevLevelRef.current !== null && currentLevel > prevLevelRef.current) {
      setLevelUpState({
        userId,
        value: { oldLevel: prevLevelRef.current, newLevel: currentLevel }
      });
    }
    prevLevelRef.current = currentLevel;
  }, [currentLevel, user, freshUserFetched, userId]);

  const dismissLevelUp = useCallback(() => setLevelUpState((prev) => ({ ...prev, value: null })), []);

  const markOnboardingComplete = useCallback(() => {
    setOnboardingOverrideUserId(userId || 'me');
  }, [userId]);

  const reloadGameData = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.avatar(userScopedAvatarKey) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.companionStats(userScopedAvatarKey) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.userMe(userScopedAvatarKey) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.items(userScopedAvatarKey) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.collections(userScopedAvatarKey) }),
    ]);
  }, [queryClient, userScopedAvatarKey]);

  const updateAvatar = useCallback(
    async (updates: Partial<Avatar>) => {
      if (!user) throw new Error('User not logged in');
      const response = await api.put<Avatar>('/api/avatars/me/appearance', updates);
      queryClient.invalidateQueries({ queryKey: queryKeys.avatar(userScopedAvatarKey) });
      return response;
    },
    [user, queryClient, userScopedAvatarKey]
  );

  const equipAvatarItem = useCallback(
    async (slot: string, itemId: string) => {
      try {
        const updatedAvatar = await api.post<Avatar>('/api/avatars/equip', {
          slot,
          item_id: itemId,
        });
        if (slot === 'hud_skin') {
          setTheme(itemId);
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.avatar(userScopedAvatarKey) }),
          queryClient.invalidateQueries({ queryKey: queryKeys.items(userScopedAvatarKey) }),
        ]);
        return updatedAvatar;
      } catch (error) {
        console.error('Equip failed', error);
        throw error;
      }
    },
    [setTheme, queryClient, userScopedAvatarKey]
  );

  const value = useMemo<GameContextValue>(
    () => ({
      avatar,
      avatarItems,
      avatarCollections,
      loading,
      onboardingCompleted,
      sentinelTier,
      companionStats,
      pendingTierUpgrade,
      levelUp,
      currentXP,
      currentLevel,
      xpToNextLevel: xpToNextLevelVal,
      progressInLevel,
      dismissLevelUp,
      markOnboardingComplete,
      updateAvatar,
      equipAvatarItem,
      reloadGameData,
      updateScenarioProgress: reloadGameData,
      lootEarned,
      setLootEarned,
      dismissLoot,
    }),
    [
      avatar,
      avatarItems,
      avatarCollections,
      loading,
      onboardingCompleted,
      sentinelTier,
      companionStats,
      pendingTierUpgrade,
      levelUp,
      currentXP,
      currentLevel,
      xpToNextLevelVal,
      progressInLevel,
      dismissLevelUp,
      markOnboardingComplete,
      updateAvatar,
      equipAvatarItem,
      reloadGameData,
      lootEarned,
      dismissLoot,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within GameProvider');
  }
  return context;
}
