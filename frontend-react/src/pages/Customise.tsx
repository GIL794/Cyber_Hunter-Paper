import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useForm, useStore } from '@tanstack/react-form';
import { useGame } from '../contexts/GameContext';
import { useAuth } from '../contexts/AuthContext';
import { useAICompanion } from '../hooks/useAICompanion';
import toast from 'react-hot-toast';
import { HudFrame, NeonButton, RouteState } from '../components/ui';
import BinaryRain from '../components/ui/BinaryRain';
import { IconLock } from '../components/ui/icons';
import AvatarViewer from '../components/AvatarViewer';
import styles from './Customise.module.css';

const SLOT_DEFINITIONS = [
  { id: 'head', label: 'Headgear', icon: '🧢' },
  { id: 'torso', label: 'Torso', icon: '👕' },
  { id: 'legs', label: 'Legwear', icon: '👖' },
  { id: 'feet', label: 'Footwear', icon: '👟' },
  { id: 'weapon_primary', label: 'Primary Weapon', icon: '⚔️' },
  { id: 'gadget', label: 'Gadget', icon: '📟' },
  { id: 'companion_skin', label: 'Companion', icon: '🤖' },
  { id: 'hud_skin', label: 'HUD Theme', icon: '🖥️' },
];

const AVATAR_PRESETS = [
  { id: 'cyber_guardian', label: 'Cyber Guardian' },
  { id: 'code_warrior', label: 'Code Warrior' },
  { id: 'security_ninja', label: 'Security Ninja' },
  { id: 'tech_wizard', label: 'Tech Wizard' },
  { id: 'digital_detective', label: 'Digital Detective' },
  { id: 'firewall_phoenix', label: 'Firewall Phoenix' },
];

export default function Customise(): JSX.Element {
  const {
    avatar,
    avatarItems,
    avatarCollections,
    loading,
    reloadGameData,
    updateAvatar,
    equipAvatarItem,
  } = useGame();

  const { user } = useAuth();
  const userId = user?.user_id || user?.id;
  const { companion } = useAICompanion(userId);

  const [selectedSlot, setSelectedSlot] = useState<string>('torso');
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const nameForm = useForm({
    defaultValues: {
      avatarName: '',
    },
    onSubmit: async ({ value }) => {
      if (!value.avatarName.trim()) {
        toast.error('Please enter an agent name');
        return;
      }
      try {
        await updateAvatar({ name: value.avatarName.trim() });
        toast.success('Identity updated');
      } catch {
        toast.error('Failed to update identity');
      }
    },
  });
  const avatarName = useStore(nameForm.store, (state) => state.values.avatarName);

  useEffect(() => {
    if (avatar) {
      nameForm.setFieldValue('avatarName', (avatar as Record<string, unknown>)?.name as string || '');
    }
  }, [avatar, nameForm]);

  useEffect(() => {
    const onResize = (): void => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const layoutMode = viewportWidth >= 1280 ? 'cinematic' : viewportWidth >= 1024 ? 'tactical' : 'compact';

  const handleSaveName = async (): Promise<void> => {
    await nameForm.handleSubmit();
  };

  const selectedPreset =
    (((avatar as Record<string, unknown>)?.appearance as Record<string, unknown> | undefined)?.preset as string | undefined)
    || ((avatar as Record<string, unknown>)?.preset as string | undefined)
    || 'cyber_guardian';

  const handlePresetSelect = async (presetId: string): Promise<void> => {
    if (presetId === selectedPreset) return;
    try {
      await updateAvatar({ preset: presetId });
      toast.success('Avatar preset updated');
    } catch {
      toast.error('Failed to update avatar preset');
    }
  };

  const getEquippedItemId = (slotId: string): string | null => {
    if (!avatar) return null;
    const equipped = (avatar as Record<string, unknown>)?.equipped as Record<string, unknown> | undefined;
    if (equipped && equipped[slotId]) return equipped[slotId] as string;
    return null;
  };

  const handleEquip = async (itemId: string): Promise<void> => {
    try {
      await equipAvatarItem(selectedSlot, itemId);
      toast.success('Gear equipped');
    } catch (err) {
      console.error(err);
      toast.error('Failed to equip item');
    }
  };

  const slotItems = ((avatarItems || []) as unknown[]).filter((item: unknown) => (item as Record<string, unknown>).slot === selectedSlot);
  const equippedId = getEquippedItemId(selectedSlot);

  /** Resolve avatar.equipped (slot -> item_id) into full item objects for AvatarViewer so all wearables are visible. */
  const equippedForViewer = (() => {
    const equippedMap = (avatar as Record<string, unknown>)?.equipped as Record<string, string> | undefined;
    const legacy = (avatar as Record<string, unknown>)?.equipped_items as Record<string, string> | undefined;
    const slotToId = equippedMap || legacy || {};
    const itemsList = (avatarItems || []) as Record<string, unknown>[];
    const byId = new Map(itemsList.map((i) => [i.id as string, i]));
    return Object.entries(slotToId)
      .filter(([, id]) => id && byId.has(id))
      .map(([slot, id]) => ({ ...byId.get(id)!, slot }));
  })();

  const derivedStats = (() => {
    const stats = (avatar as Record<string, unknown>)?.stats as Record<string, unknown> | undefined;
    const toStatValue = (value: unknown): number | null => (typeof value === 'number' ? Math.max(0, Math.min(100, value)) : null);
    return [
      { label: 'STEALTH', pct: toStatValue(stats?.stealth ?? stats?.security_awareness) },
      { label: 'HACKING', pct: toStatValue(stats?.hacking ?? stats?.technical) },
      { label: 'SOCIAL', pct: toStatValue(stats?.social ?? stats?.communication) },
    ];
  })();

  if (loading && !avatar) {
    return (
      <div className={`${styles.customisePage} route-content-container route-content-fill`}>
        <div className={styles.customiseBackground}>
          <BinaryRain
            density={0.8}
            speed={1.2}
            opacity={0.85}
            color="cyan"
          />
        </div>
        <RouteState title="OPERATIVE LOADOUT" message="Loading avatar profile..." />
      </div>
    );
  }

  if (!avatar) {
    return (
      <div className={`${styles.customisePage} route-content-container route-content-fill`}>
        <div className={styles.customiseBackground}>
          <BinaryRain
            density={0.8}
            speed={1.2}
            opacity={0.85}
            color="cyan"
          />
        </div>
        <RouteState
          title="OPERATIVE LOADOUT"
          message="Avatar data unavailable."
          actions={<NeonButton variant="cyan" size="sm" onClick={reloadGameData}>Retry Sync</NeonButton>}
        />
      </div>
    );
  }

  return (
    <div className={`${styles.customisePage} route-content-container route-content-fill`}>
      <div className={styles.customiseBackground}>
        <BinaryRain
          density={0.8}
          speed={1.2}
          opacity={0.85}
          color="cyan"
        />
      </div>
      <div className={styles.header}>
        <h1 className="glitch-text" data-text="OPERATIVE LOADOUT">OPERATIVE LOADOUT</h1>
        <div className={styles.identityBar}>
          <input
            type="text"
            value={avatarName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => nameForm.setFieldValue('avatarName', e.target.value)}
            placeholder="CODENAME"
            className={styles.codenameInput}
          />
          <NeonButton size="sm" onClick={handleSaveName}>UPDATE ID</NeonButton>
        </div>
      </div>

      <div className={`${styles.loadoutContainer} ${styles[layoutMode]}`}>
        {/* Left Column: Avatar Preview */}
        <div className={styles.viewerColumn}>
          <HudFrame title="OPERATIVE PREVIEW">
            <AvatarViewer avatar={avatar} items={equippedForViewer} companionData={companion} layoutMode={layoutMode} />
            <div className={styles.statsDisplay}>
              <h3>OPERATIVE STATS</h3>
              {derivedStats.map(s => (
                <div key={s.label} className={styles.statRow}>
                  <span>{s.label} {s.pct == null ? '— --' : `— ${Math.round(s.pct)}%`}</span>
                  <div className={styles.statBar}>
                    <motion.div
                      className={styles.statFill}
                      initial={{ width: 0 }}
                      animate={{ width: `${s.pct ?? 0}%` }}
                      transition={{ duration: 0.8 }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.presetSection}>
              <h3>AVATAR PRESET</h3>
              <div className={styles.presetGrid}>
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`${styles.presetBtn} ${selectedPreset === preset.id ? styles.presetBtnActive : ''}`}
                    onClick={() => handlePresetSelect(preset.id)}
                    aria-pressed={selectedPreset === preset.id}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </HudFrame>
        </div>

        {/* Middle Column: Slot Selection */}
        <div className={styles.slotsColumn}>
          <HudFrame title="GEAR SLOTS" variant="magenta">
            <div className={styles.slotsGrid}>
              {SLOT_DEFINITIONS.map((slot) => {
                const currentEquippedId = getEquippedItemId(slot.id);
                const itemMeta = ((avatarItems || []) as unknown[]).find((i: unknown) => (i as Record<string, unknown>).id === currentEquippedId) as Record<string, unknown> | undefined;

                return (
                  <button
                    key={slot.id}
                    className={`${styles.slotBtn} ${selectedSlot === slot.id ? styles.active : ''}`}
                    onClick={() => setSelectedSlot(slot.id)}
                    aria-label={`Select ${slot.label} slot`}
                    aria-selected={selectedSlot === slot.id}
                    role="tab"
                  >
                    <div className={styles.slotIcon} aria-hidden="true">{slot.icon}</div>
                    <div className={styles.slotInfo}>
                      <span className={styles.slotLabel}>{slot.label}</span>
                      <span className={styles.slotItemName}>
                        {itemMeta ? (itemMeta.name as string) : 'EMPTY'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </HudFrame>
        </div>

        {/* Right Column: Item Inventory */}
        <div className={styles.inventoryColumn}>
          <HudFrame title={`INVENTORY // ${SLOT_DEFINITIONS.find(s => s.id === selectedSlot)?.label.toUpperCase()}`}>
            <div className={styles.inventoryList} role="tabpanel" aria-label={`${selectedSlot} items`}>
              {slotItems.length === 0 ? (
                <div className={styles.emptyInventory}>NO ITEMS FOR THIS SLOT YET</div>
              ) : (
                slotItems.map((item: unknown) => {
                  const rec = item as Record<string, unknown>;
                  return (
                  <motion.button
                    key={rec.id as string}
                    className={`${styles.inventoryItem} ${!rec.owned ? styles.locked : ''} ${equippedId === rec.id ? styles.equipped : ''} ${styles[`rarity_${rec.rarity}`]}`}
                    onClick={() => rec.owned && handleEquip(rec.id as string)}
                    whileHover={rec.owned ? { scale: 1.01 } : {}}
                    disabled={!rec.owned}
                    role="radio"
                    aria-checked={equippedId === rec.id}
                    aria-label={`${rec.name} - ${rec.rarity} ${!rec.owned ? '(Locked)' : ''}`}
                  >
                    <>
                    <div className={styles.itemHeader}>
                      <span className={`${styles.rarityBadge} ${styles[rec.rarity as string] || ''}`}>{String(rec.rarity)}</span>
                      {rec.owned ? (
                        equippedId === rec.id && <span className={`${styles.statusBadge} ${styles.equipped}`}>EQUIPPED</span>
                      ) : (
                        <span className={`${styles.statusBadge} ${styles.lockedBadge}`}><IconLock size={10} /> LOCKED</span>
                      )}
                    </div>
                    <div className={styles.itemName}>{String(rec.name)}</div>
                    <div className={styles.itemDesc}>{String(rec.description ?? '')}</div>
                    {rec.lore_text && <div className={styles.itemLore}>"{String(rec.lore_text)}"</div>}
                    {rec.learning_link && (
                      <div className={styles.itemLearning}>
                        <span aria-hidden="true">📚</span>
                        <span>{String(rec.learning_link)}</span>
                      </div>
                    )}
                    {!rec.owned && rec.locked_hint && (
                      <div className={styles.unlockHint}><IconLock size={10} /> {String(rec.locked_hint)}</div>
                    )}
                    </>
                  </motion.button>
                  );
                })
              )}
            </div>
          </HudFrame>
        </div>
      </div>

      {/* Collections Section */}
      <div className={styles.collectionsSection}>
        <h2>COLLECTIONS</h2>
        <div className={styles.collectionsScroll}>
          {((avatarCollections || []) as Record<string, unknown>[]).map((coll: Record<string, unknown>) => (
            <div key={coll.id as string} className={styles.collCard}>
              <div className={styles.collHeader}>
                <h4>{coll.name as string}</h4>
                <span>{coll.owned_count as number}/{coll.total_count as number}</span>
              </div>
              <div className={styles.progressTrack}>
                <div
                  className={styles.progressFill}
                  style={{ width: `${((coll.owned_count as number) / (coll.total_count as number)) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
