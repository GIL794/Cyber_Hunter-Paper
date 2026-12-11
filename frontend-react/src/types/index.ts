/** User and auth */
export interface User {
  /** Backend returns MongoDB ObjectId as string; accept both for compatibility */
  user_id?: string | number;
  id?: string | number;
  username?: string;
  email?: string;
  role?: 'admin' | 'user';
  profile?: {
    onboarding_completed?: boolean;
  };
  game_stats?: {
    experience_points?: number;
  };
}

export interface LoginResponse {
  access_token: string;
  user_id: string | number;
}

/** Game / avatar */
export interface GameStats {
  experience_points?: number;
}

export interface Avatar {
  active_hud_theme_id?: string;
  [key: string]: unknown;
}

export interface SentinelTier {
  tier: number;
  label: string;
  color?: string;
  description?: string;
}

export interface LevelUp {
  oldLevel: number;
  newLevel: number;
}

export type ThemeId = 'cyberpunk_2077' | 'hud_default' | 'hud_red_alert' | 'hud_matrix_green' | string;

/** Config: sentinel abilities */
export interface SentinelAbility {
  id: string;
  tier: number;
  icon: string;
  name: string;
  description: string;
  unlockLevel: number;
}

/** Config: outcome narratives */
export interface OutcomeNarrative {
  code: string;
  title: string;
  flavour: string;
}

/** Loot item (minimal for overlay) */
export interface LootItem {
  id?: string;
  name?: string;
  [key: string]: unknown;
}

/** Accessibility / Low FX (FRONTEND_IMPLEMENTATION_PLAN Phase 1) */
export interface AccessibilitySettings {
  lowFx?: boolean;
  reducedMotion?: boolean;
}

/** Sentinel status for HUD pill (Phase 3) */
export interface SentinelStatus {
  tier: number;
  online: boolean;
  label?: string;
}

/** Mission Intel panel (Phase 2) */
export interface MissionIntel {
  title: string;
  description?: string;
  learningTags?: string[];
  difficultyLabel?: string;
}

/** Next best mission recommendation (Phase 4) */
export interface ScenarioRecommendation {
  scenario: Record<string, unknown>;
  reason?: string;
  difficultyLabel?: string;
  estimatedMinutes?: number;
}

/** Skill Snapshot item for Navigation (Phase 5) */
export interface SkillSnapshotItem {
  domain: string;
  mastery: number;
}

/** Landing journey step (Phase 6) */
export interface JourneyStep {
  stage: string;
  label: string;
  estimatedTime?: string;
  outcome?: string;
}
