import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HudFrame, NeonButton, TerminalText, DataTicker } from './ui';
import BinaryRain from './ui/BinaryRain';
import AIDisclosure from './AIDisclosure';
import { IconTarget, IconChat, IconBolt } from './ui/icons';
import type { JourneyStep } from '../types';
import styles from './Landing.module.css';

const FEATURES = [
  { Icon: IconTarget, title: 'ADAPTIVE MISSIONS', desc: 'AI-tailored scenarios that match your skill level' },
  { Icon: IconChat, title: 'AI COMPANION', desc: 'Sentinel guides you through every challenge' },
  { Icon: IconBolt, title: 'LEVEL UP', desc: 'Earn XP, unlock badges, track your cyber fitness' },
];

const WHAT_YOU_MASTER: { id: string; label: string }[] = [
  { id: '1', label: 'Identify phishing and social engineering tactics' },
  { id: '2', label: 'Apply incident response basics and secure workflows' },
  { id: '3', label: 'Use the AI companion to adapt difficulty and get hints' },
  { id: '4', label: 'Track progress across Bloom taxonomy and skill domains' },
  { id: '5', label: 'Demonstrate measurable uplift in security awareness' },
];

const JOURNEY_STEPS: JourneyStep[] = [
  { stage: 'beginner', label: 'Cyber Novice', estimatedTime: '1–2 weeks', outcome: 'Complete first missions and learn core concepts' },
  { stage: 'defender', label: 'Field Agent', estimatedTime: '2–4 weeks', outcome: 'Handle multi-step scenarios and use Sentinel effectively' },
  { stage: 'sentinel', label: 'Cyber Veteran', estimatedTime: 'Ongoing', outcome: 'Master adaptive challenges and mentor-level decisions' },
];

const ANIMATION_SPEED_FACTOR = 0.9;
const adjustTiming = (seconds: number): number => Number((seconds * ANIMATION_SPEED_FACTOR).toFixed(3));
const TERMINAL_TEXT_SPEED = Math.round(30 * ANIMATION_SPEED_FACTOR);

export default function Landing(): JSX.Element {
  const navigate = useNavigate();
  const [showDisclosure, setShowDisclosure] = useState(false);

  return (
    <div className={styles.landing}>
      <BinaryRain
        density={0.8}
        speed={1.2}
        opacity={0.85}
        color="cyan"
      />
      <motion.div
        className={styles.gridBackground}
        initial={{ opacity: 0 }}
        animate={{ opacity: 3 }}
        transition={{ duration: adjustTiming(0.8) }}
      />

      <div className={styles.particles}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className={styles.particle} />
        ))}
      </div>

      <motion.div
        className={styles.tickerWrap}
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: adjustTiming(0.2), duration: adjustTiming(0.4) }}
      >
        <DataTicker
          items={[
            'THREAT LEVEL: ELEVATED',
            'ACTIVE OPERATIVES: 42',
            'SCENARIOS AVAILABLE: 5',
            'AI COMPANION: ONLINE',
            'FIREWALL STATUS: NOMINAL',
            'ENCRYPTION: AES-256',
          ]}
        />
      </motion.div>

      <section className={styles.hero}>
        <motion.h1
          className={`${styles.title} glitch-text`}
          data-text="CYBER_HUNTER"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: adjustTiming(0.5), duration: adjustTiming(0.5), type: 'spring', stiffness: 200 }}
        >
          CYBER_HUNTER
        </motion.h1>

        <motion.div
          className={styles.tagline}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: adjustTiming(0.8) }}
        >
          <TerminalText
            text="Initialising secure connection... Access granted."
            speed={TERMINAL_TEXT_SPEED}
          />
        </motion.div>

        <motion.p
          className={styles.body}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: adjustTiming(1.8), duration: adjustTiming(0.3) }}
        >
          A GenAI-powered cybersecurity training platform. Learn to defend.
          Level up. Outsmart the threat.
        </motion.p>

        <motion.div
          className={styles.ctaWrap}
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: adjustTiming(2.1), duration: adjustTiming(0.4) }}
        >
          <NeonButton
            variant="cyan"
            size="lg"
            glitch
            onClick={() => navigate('/login')}
          >
            ▶ ENTER THE GRID
          </NeonButton>
        </motion.div>

        <div className={styles.features}>
          {FEATURES.map(({ Icon, title, desc }, i) => (
            <motion.div
              key={title}
              className={styles.featureWrapper}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: adjustTiming(2.4 + i * 0.15), duration: adjustTiming(0.4) }}
            >
              <HudFrame className={styles.featureCard} ariaLabel={title}>
                <div className={styles.featureIcon}>
                  <Icon size={32} />
                </div>
                <div className={styles.featureTitle}>{title}</div>
                <div className={styles.featureDesc}>{desc}</div>
              </HudFrame>
            </motion.div>
          ))}
        </div>
      </section>

      <motion.section
        className={styles.whatYouMaster}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: adjustTiming(2.6), duration: adjustTiming(0.4) }}
        aria-labelledby="what-you-master-heading"
      >
        <h2 id="what-you-master-heading" className={styles.sectionHeading}>What you&apos;ll master</h2>
        <ul className={styles.masterList}>
          {WHAT_YOU_MASTER.map((item) => (
            <li key={item.id} className={styles.masterItem}>{item.label}</li>
          ))}
        </ul>
      </motion.section>

      <motion.section
        className={styles.journeyStrip}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: adjustTiming(2.8), duration: adjustTiming(0.4) }}
        aria-labelledby="journey-heading"
      >
        <h2 id="journey-heading" className={styles.sectionHeading}>Learning journey</h2>
        <div className={styles.journeySteps}>
          {JOURNEY_STEPS.map((step, i) => (
            <div key={step.stage} className={styles.journeyStep}>
              <span className={styles.journeyLabel}>{step.label}</span>
              {step.estimatedTime && <span className={styles.journeyTime}>{step.estimatedTime}</span>}
              {step.outcome && <span className={styles.journeyOutcome}>{step.outcome}</span>}
              {i < JOURNEY_STEPS.length - 1 && <span className={styles.journeyArrow}>→</span>}
            </div>
          ))}
        </div>
      </motion.section>

      <motion.footer
        className={styles.footer}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: adjustTiming(3.0), duration: adjustTiming(0.4) }}
      >
        <span>AI-generated content is used in this platform.</span>
        <span className={styles.footerDot}>·</span>
        <button type="button" className={styles.footerLink} onClick={() => setShowDisclosure(true)}>About AI in Cyber_Hunter</button>
        <span className={styles.footerDot}>·</span>
        <span>Aligned with NIST and MITRE ATT&amp;CK frameworks.</span>
        <span className={styles.footerDot}>·</span>
        <span>Measurable uplift in phishing resilience.</span>
        <span className={styles.footerDot}>·</span>
        <span>v0.1.0-alpha</span>
      </motion.footer>

      {showDisclosure && (
        <AIDisclosure
          isOpen={showDisclosure}
          onClose={() => setShowDisclosure(false)}
        />
      )}
    </div>
  );
}
