import DataTicker from './ui/DataTicker';
import HudModal from './ui/HudModal';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import styles from './ScenarioHub.module.css';

const scenarioDossiers: Record<string, { synopsis: string; objectives: string[]; sources?: string[] }> = {
  phishing_email_investigation_2026: {
    synopsis: 'Investigate a corporate phishing attack and identify the indicators that reveal a malicious email campaign.',
    objectives: [
      'Spot phishing red flags in message headers and content',
      'Trace the likely attacker infrastructure and delivery path',
      'Identify the affected accounts and containment steps',
      'Recommend controls to reduce future email-based compromise',
    ],
    sources: [
      'https://www.cisa.gov/news-events/phishing-guidance',
      'https://www.ncsc.gov.uk/guidance/email-authentication',
      'https://www.cisa.gov/topics/email-security',
    ],
  },
  network_perimeter_guard_2026: {
    synopsis: 'Harden the organization’s network edge by reviewing firewall rules, segmentation boundaries, and exposed services.',
    objectives: [
      'Evaluate firewall rules for least-privilege access',
      'Identify unnecessary inbound exposure and risky services',
      'Apply segmentation to isolate sensitive assets',
      'Prioritize perimeter controls that reduce attack surface',
    ],
    sources: [
      'https://www.cisa.gov/topics/architecture-design/zero-trust-maturity-model',
      'https://www.nist.gov/cyberframework',
      'https://www.cisa.gov/resources-tools/resources/implementing-network-segmentation',
    ],
  },
  social_engineering_defense_2026: {
    synopsis: 'Train staff to recognize impersonation, urgency pressure, and pretexting attempts before credentials or data are exposed.',
    objectives: [
      'Recognize common manipulation tactics used in vishing and pretexting',
      'Verify identity through trusted out-of-band channels',
      'Refuse requests for credentials, tokens, or sensitive records',
      'Escalate suspicious contact through the incident process',
    ],
    sources: [
      'https://www.cisa.gov/topics/cyber-threats-and-advisories/social-engineering',
      'https://www.ncsc.gov.uk/guidance/phishing',
      'https://www.ftc.gov/business-guidance/small-businesses/cybersecurity/social-engineering-scams',
    ],
  },
  password_security_fundamentals_2026: {
    synopsis: 'Build strong password habits by comparing weak patterns, password manager usage, and modern account protection practices.',
    objectives: [
      'Identify weak password patterns and reuse risks',
      'Choose longer, unique passwords or passphrases',
      'Use a password manager to reduce reuse and friction',
      'Enable multi-factor authentication wherever possible',
    ],
    sources: [
      'https://pages.nist.gov/800-63-3/sp800-63b.html',
      'https://www.cisa.gov/secure-our-world/use-strong-passwords',
      'https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online/passwords',
    ],
  },
  password_security_challenge_2026: {
    synopsis: 'Respond to an account-security incident by weighing recovery steps, authentication factors, and breach indicators.',
    objectives: [
      'Triages account compromise symptoms and lockout events',
      'Choose the safest recovery path for a threatened account',
      'Separate secure recovery actions from risky shortcuts',
      'Reinforce MFA and monitoring after the incident',
    ],
    sources: [
      'https://www.cisa.gov/secure-our-world/multi-factor-authentication',
      'https://pages.nist.gov/800-63-3/sp800-63b.html',
      'https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online/passwords',
    ],
  },
  social_engineering_sim_2026: {
    synopsis: 'Work through a simulated vishing and pretexting scenario that pressures you into revealing sensitive information.',
    objectives: [
      'Distinguish legitimate requests from manipulated urgency',
      'Challenge caller claims and verify through official channels',
      'Protect tokens, codes, and internal information under pressure',
      'Document and report the incident clearly after detection',
    ],
    sources: [
      'https://www.cisa.gov/topics/cyber-threats-and-advisories/social-engineering',
      'https://www.ncsc.gov.uk/guidance/phishing',
      'https://www.ftc.gov/business-guidance/small-businesses/cybersecurity/social-engineering-scams',
    ],
  },
  privacy_data_protection_2026: {
    synopsis: 'Handle sensitive records in line with privacy, consent, minimisation, and retention expectations.',
    objectives: [
      'Apply data minimisation to requests for personal information',
      'Distinguish lawful processing from unnecessary collection',
      'Identify when access, retention, or sharing is too broad',
      'Recommend privacy-preserving handling and escalation paths',
    ],
    sources: [
      'https://gdpr.eu/article-5-how-to-process-personal-data/',
      'https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/',
      'https://www.cisa.gov/topics/identity-and-access-management/data-protection',
    ],
  },
  network_security_fundamentals_2026: {
    synopsis: 'Review core network defense concepts including packet inspection, firewall policy, and traffic containment.',
    objectives: [
      'Interpret packet and log evidence for suspicious traffic',
      'Assess firewall and routing controls for least privilege',
      'Differentiate safe network behavior from exposed services',
      'Propose monitoring and containment improvements',
    ],
    sources: [
      'https://www.nist.gov/cyberframework',
      'https://www.cisa.gov/resources-tools/resources/network-security',
      'https://www.cisa.gov/topics/architecture-design/zero-trust-maturity-model',
    ],
  },
};

export interface Scenario {
  scenario_id?: string;
  _id?: string;
  title?: string;
  is_active?: boolean;
  difficulty?: string;
  type?: string;
  description?: string;
}

interface ScenarioHubProps {
  scenarios?: Scenario[];
  analyticsMap?: Record<string, unknown>;
  onLaunch?: (scenarioId: string) => void;
  onHover?: (scenarioId: string) => void;
  tickerItems?: string[];
}

const DIFFICULTY_LABELS: Record<string, { label: string; cls: string }> = {
  beginner: { label: 'BEGINNER', cls: 'diffBeginner' },
  intermediate: { label: 'INTERMEDIATE', cls: 'diffIntermediate' },
  advanced: { label: 'ADVANCED', cls: 'diffAdvanced' },
  expert: { label: 'EXPERT', cls: 'diffExpert' },
};

const MISSION_ICONS: Record<string, string> = {
  phishing: '[phi]',
  email: '[@]',
  network: '[net]',
  network_security: '[net]',
  password: '[pwd]',
  social_engineering: '[soc]',
  privacy: '[prv]',
  malware: '[mal]',
  forensics: '[fsc]',
  default: '[>]',
};

function getMissionIcon(type: string = ''): string {
  const key = type.toLowerCase();
  for (const [k, v] of Object.entries(MISSION_ICONS)) {
    if (key.includes(k)) return v;
  }
  return MISSION_ICONS.default;
}

interface ScenarioCardInnerProps {
  scenarioId: string;
  onHover?: (id: string) => void;
  children: React.ReactNode;
}

function ScenarioCardInner({ scenarioId, onHover, children }: ScenarioCardInnerProps) {
  return (
    <div
      className={styles.cardInner}
      onMouseEnter={() => onHover?.(scenarioId)}
      onFocus={() => onHover?.(scenarioId)}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export default function ScenarioHub({
  scenarios = [],
  analyticsMap = {},
  onLaunch,
  onHover,
  tickerItems = [],
}: ScenarioHubProps): JSX.Element {
  const [dossierMission, setDossierMission] = useState<string | null>(null);

  // Only use real backend data, never add placeholder or default scenarios
  const scenarioList = Array.isArray(scenarios) ? scenarios.filter(s => s && (s.scenario_id || s._id)) : [];

  return (
    <div className={styles.hub}>
      {tickerItems.length > 0 && (
        <DataTicker items={tickerItems} />
      )}
      {/* Accessibility: Live region for status/badge updates */}
      <div aria-live="polite" style={{position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden'}}>
        {scenarioList.map((scenario) => {
          const scenarioId = (scenario.scenario_id ?? scenario._id) as string;
          const title = (scenario.title as string) ?? 'Untitled Scenario';
          const isActive = (scenario.is_active as boolean | undefined) ?? true;
          const progress = (analyticsMap[scenarioId] as Record<string, unknown>)?.overall_progress as number | undefined;
          let status = '';
          if (typeof progress === 'number') {
            if (progress >= 100) status = 'Completed';
            else if (progress > 0) status = 'In Progress';
            else status = 'Not Started';
          } else {
            status = isActive ? 'Not Started' : 'Locked';
          }
          return `${title}: ${status}${typeof progress === 'number' ? ` (${Math.round(progress)}%)` : ''}`;
        }).join(' | ')}
      </div>
      <div className={styles.cardsGrid}>
        {scenarioList.map((scenario) => {
          const scenarioId = (scenario.scenario_id ?? scenario._id) as string;
          const title = (scenario.title as string) ?? 'Untitled Scenario';
          const isActive = (scenario.is_active as boolean | undefined) ?? true;
          const isPlayable = isActive;
          const progress = (analyticsMap[scenarioId] as Record<string, unknown>)?.overall_progress as number | undefined;
          const difficulty = ((scenario.difficulty as string) || 'beginner').toLowerCase();
          const missionType = (scenario.type as string) || '';
          const diffInfo = DIFFICULTY_LABELS[difficulty] || DIFFICULTY_LABELS.beginner;
          const cardDifficultyClass = difficulty === 'beginner'
            ? styles.cardBeginner
            : difficulty === 'intermediate'
              ? styles.cardIntermediate
              : (difficulty === 'advanced' || difficulty === 'expert')
                ? styles.cardAdvanced
                : styles.cardDefault;
          const icon = getMissionIcon(missionType);

          // Determine mission status
          let statusBadge = null;
          let cardStatusClass = '';
          if (typeof progress === 'number') {
            if (progress >= 100) {
              statusBadge = <span className={styles.completedBadge}>COMPLETED</span>;
              cardStatusClass = styles.cardCompleted;
            } else if (progress > 0) {
              statusBadge = <span className={styles.inProgressBadge}>IN PROGRESS</span>;
              cardStatusClass = styles.cardInProgress;
            } else {
              statusBadge = <span className={styles.notStartedBadge}>NOT STARTED</span>;
            }
          } else {
            statusBadge = <span className={styles.notStartedBadge}>NOT STARTED</span>;
          }
          return (
            <motion.div
              key={scenarioId}
              className={`${styles.card} ${cardDifficultyClass} ${!isPlayable ? styles.cardLocked : ''} ${cardStatusClass}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              whileHover={isPlayable ? { scale: 1.02 } : {}}
              whileTap={isPlayable ? { scale: 0.98 } : {}}
            >
              <ScenarioCardInner
                scenarioId={scenarioId}
                onHover={onHover}
              >
                <div className={styles.cardHeader}>
                  <span className={styles.missionIcon}>{icon}</span>
                  <span className={styles.cardTitle}>{title}</span>
                  {statusBadge}
                </div>
                <div className={styles.metaRow}>
                  <span
                    className={`${styles.diffBadge} ${styles[diffInfo.cls]}`}
                    title={`Difficulty: ${diffInfo.label}`}
                    aria-label={`Difficulty: ${diffInfo.label}`}
                  >
                    {diffInfo.label}
                  </span>
                  {typeof progress === 'number' && (
                    <span
                      className={styles.progressBadge}
                      title={`Progress: ${Math.round(progress)}% complete`}
                      aria-label={`Progress: ${Math.round(progress)}% complete`}
                    >
                      {Math.round(progress)}%
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.dossierIcon}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDossierMission(scenarioId);
                    }}
                    title="Mission dossier"
                    aria-label="View mission dossier"
                  >
                    ⓘ
                  </button>
                  <div className={styles.metaSpacer} />
                  {isPlayable ? (
                    <button
                      type="button"
                      className={styles.playBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onLaunch?.(scenarioId);
                      }}
                      title="Play this scenario"
                      aria-label={`Play scenario: ${title}`}
                    >
                      Play Scenario
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`${styles.playBtn} ${styles.playBtnLocked}`}
                      disabled
                      title="This mission is locked. Complete previous missions to unlock."
                      aria-label={`Locked mission: ${title}. Complete previous missions to unlock.`}
                    >
                      🔒 Locked Mission
                    </button>
                  )}
                </div>
              </ScenarioCardInner>
            </motion.div>
          );
        })}
      </div>

      {/* Dossier Modal */}
      <AnimatePresence>
        {dossierMission && (
          <HudModal isOpen title="Mission Dossier" onClose={() => setDossierMission(null)}>
            <div className={styles.dossierModal}>
              <h2>Mission Dossier</h2>
              <div className={styles.dossierTitle}>
                {scenarioList.find((s) => (s.scenario_id ?? s._id) === dossierMission)?.title as string}
              </div>
              <div className={styles.dossierSynopsis}>
                {scenarioDossiers[dossierMission]?.synopsis ?? 'No synopsis available.'}
              </div>
              <div className={styles.dossierObjectives}>
                <b>Objectives:</b>
                <ul>
                  {(scenarioDossiers[dossierMission]?.objectives ?? []).map((obj, i) => (
                    <li key={i}>{obj}</li>
                  ))}
                </ul>
              </div>
            </div>
          </HudModal>
        )}
      </AnimatePresence>



    </div>
  );
}
