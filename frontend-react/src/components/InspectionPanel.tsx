import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from './InspectionPanel.module.css';

interface EvidenceOption {
  text: string;
  correct: boolean;
  explanation?: string;
}

interface InspectionObject {
  name: string;
  evidence: Record<string, unknown> & { type: string };
  options: EvidenceOption[];
  points: number;
}

interface InspectionPanelProps {
  object: InspectionObject;
  onClose: () => void;
  onAction: (optionIndex: number, isCorrect: boolean, points: number) => void;
}

interface FeedbackState {
  correct: boolean;
  explanation?: string;
  points: number;
}

function renderEvidence(evidence: Record<string, unknown> & { type: string }): React.ReactNode {
  switch (evidence.type) {
    case 'email':
      return (
        <div className={styles.emailMock}>
          <div><b>FROM:</b> <span className={styles.suspicious}>{String(evidence.from ?? '')}</span></div>
          <div><b>TO:</b> {String(evidence.to ?? '')}</div>
          <div><b>SUBJECT:</b> {String(evidence.subject ?? '')}</div>
          <div><b>SPF:</b> <span className={styles.suspicious}>{String(evidence.spf ?? '')}</span></div>
          <div><b>DKIM:</b> <span className={styles.suspicious}>{String(evidence.dkim ?? '')}</span></div>
        </div>
      );
    case 'filesystem':
      return (
        <div className={styles.fsMock}>
          <pre>{String(evidence.listing ?? '')}</pre>
        </div>
      );
    case 'terminal':
      return (
        <div className={styles.termMock}>
          <pre>{String(evidence.output ?? '')}</pre>
        </div>
      );
    case 'npc':
      return (
        <div className={styles.npcMock}>
          <div className={styles.npcName}>{String(evidence.npcName ?? '')}</div>
          <div className={styles.npcDialogue}>{String(evidence.dialogue ?? '')}</div>
        </div>
      );
    default:
      return <div>Unknown evidence type</div>;
  }
}

export default function InspectionPanel({ object, onClose, onAction }: InspectionPanelProps): JSX.Element {
  const [selected, setSelected] = React.useState<number | null>(null);
  const [feedback, setFeedback] = React.useState<FeedbackState | null>(null);

  const handleSelect = (i: number): void => {
    setSelected(i);
    const opt = object.options[i];
    if (!opt) return;
    setFeedback({
      correct: opt.correct,
      explanation: opt.explanation,
      points: object.points,
    });
    onAction(i, opt.correct, object.points);
  };

  return (
    <AnimatePresence>
      <motion.div
        className={styles.panelWrap}
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 120 }}
      >
        <div className={styles.header}>
          <span className={styles.objectName}>{object.name}</span>
          <button type="button" className={styles.closeBtn} onClick={onClose}>✕ CLOSE</button>
        </div>
        <div className={styles.evidenceBody}>{renderEvidence(object.evidence)}</div>
        <div className={styles.actionSection}>
          <div className={styles.assessmentPrompt}>▶ WHAT IS YOUR ASSESSMENT?</div>
          <div className={styles.optionsGrid}>
            {object.options.map((opt, i) => (
              <button
                key={i}
                type="button"
                className={
                  styles.optionBtn +
                  (selected === i
                    ? opt.correct
                      ? ' ' + styles.correct
                      : ' ' + styles.incorrect
                    : '')
                }
                onClick={() => handleSelect(i)}
                disabled={selected !== null}
              >
                {String.fromCharCode(65 + i)}. {opt.text}
              </button>
            ))}
          </div>
          {feedback && (
            <div className={feedback.correct ? styles.correctFeedback : styles.incorrectFeedback}>
              {feedback.correct
                ? `✓ CORRECT — +${feedback.points} PTS`
                : `✗ INCORRECT — ${feedback.explanation ?? ''}`}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
