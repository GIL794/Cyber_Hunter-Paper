import React, { useState } from 'react';
import { HudFrame, NeonButton } from './ui';
import styles from './ScenarioQuiz.module.css';

export interface QuizQuestionOption {
  id: string;
  text: string;
  correct: boolean;
  explanation?: string;
}

export interface QuizQuestionItem {
  id: number;
  text: string;
  options: QuizQuestionOption[];
  explanation?: string;
}

interface ScenarioQuizProps {
  title?: string;
  questions?: QuizQuestionItem[];
  onComplete?: (score: number) => void;
  isPost?: boolean;
}

const DEMO_QUESTIONS: QuizQuestionItem[] = [
  {
    id: 1,
    text: 'Which of these is a common indicator of a phishing email?',
    explanation: 'Phishing emails often use urgent or threatening language, generic greetings like "Dear Customer," and mismatched sender domains to trick victims into taking immediate action without verifying the source.',
    options: [
      { id: 'a', text: 'Urgent or threatening language', correct: true },
      { id: 'b', text: 'Generic greeting (e.g., Dear Customer)', correct: true },
      { id: 'c', text: 'Mismatched sender domain', correct: true },
      { id: 'd', text: 'All of the above', correct: true },
    ],
  },
  {
    id: 2,
    text: 'What should you do if you receive a suspicious email in your inbox?',
    explanation: 'Clicking links or replying can verify that your email is active. Forwarding it may spread the potential threat. Reporting it according to company policy helps security teams block the threat across the organization.',
    options: [
      { id: 'a', text: 'Click the link to verify it', correct: false },
      { id: 'b', text: 'Reply to the sender for clarification', correct: false },
      { id: 'c', text: 'Report it according to company policy', correct: true },
      { id: 'd', text: 'Forward it to your colleagues', correct: false },
    ],
  },
];

export default function ScenarioQuiz({
  title = 'ASSESSMENT',
  questions = [],
  onComplete,
}: ScenarioQuizProps): JSX.Element {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [feedbackState, setFeedbackState] = useState<'idle' | 'correct' | 'incorrect'>('idle');
  const [showScore, setShowScore] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  const assessmentQuestions = questions.length > 0 ? questions : DEMO_QUESTIONS;

  const calculateScore = (ans: number[]): number => {
    let correct = 0;
    ans.forEach((aIdx, qIdx) => {
      if (assessmentQuestions[qIdx]?.options[aIdx]?.correct) correct++;
    });
    return Math.round((correct / assessmentQuestions.length) * 100);
  };

  const currentConfidence = (): number => {
    if (answers.length === 0 && feedbackState === 'idle') return 100;
    const answeredCount = answers.length + (feedbackState !== 'idle' ? 0 : 0);
    if (answeredCount === 0) return 100;
    let correct = 0;
    answers.forEach((aIdx, qIdx) => {
      // Safely access current or past answer
      const q = assessmentQuestions[qIdx];
      if (q && q.options[aIdx] && q.options[aIdx].correct) correct++;
    });
    // Add current answer if feedback is showing but answer not yet in state?
    // Wait, the state `answers` is updated immediately.
    return Math.round((correct / answers.length) * 100);
  };

  const handleSelect = (idx: number): void => {
    if (feedbackState !== 'idle') return; // prevent double-clicks
    const isCorrect = assessmentQuestions[currentIdx]?.options[idx]?.correct ?? false;
    const newAnswers = [...answers];
    newAnswers[currentIdx] = idx;
    setAnswers(newAnswers);
    setFeedbackState(isCorrect ? 'correct' : 'incorrect');
  };

  const handleNext = (): void => {
    setFeedbackState('idle');
    if (currentIdx + 1 < assessmentQuestions.length) {
      setCurrentIdx(currentIdx + 1);
    } else {
      const score = calculateScore(answers);
      setFinalScore(score);
      setShowScore(true);
      setTimeout(() => {
        onComplete?.(score);
      }, 1800);
    }
  };

  if (showScore) {
    return (
      <HudFrame title={title} variant="cyan">
        <div className={styles.finished}>
          <p className={styles.finishedLabel}>ASSESSMENT COMPLETE</p>
          <div
            className={`${styles.scoreRing} ${finalScore >= 70 ? styles.scorePass : styles.scoreFail}`}
          >
            {finalScore}%
          </div>
          <p className={styles.sub}>Score recorded for learning analysis.</p>
        </div>
      </HudFrame>
    );
  }

  const question = assessmentQuestions[currentIdx];
  if (!question) return <></>;

  const currentOption = feedbackState !== 'idle' && answers[currentIdx] !== undefined
    ? question.options[answers[currentIdx]]
    : undefined;

  const explanation = currentOption?.explanation || question.explanation;

  return (
    <HudFrame title={`${title} — Q ${currentIdx + 1}/${assessmentQuestions.length}`} variant="cyan">
      <div className={styles.quiz}>
        <div className={styles.confidenceIndicator}>
          <span>Diagnostic Confidence</span>
          <span className={styles.confidenceValue}>{currentConfidence()}%</span>
        </div>
        <div className={styles.progressBar}>
          <div
            className={styles.progressFill}
            style={{ width: `${((currentIdx) / assessmentQuestions.length) * 100}%` }}
          />
        </div>
        <h3 className={styles.questionText}>{question.text}</h3>
        {feedbackState !== 'idle' && (
          <div className={feedbackState === 'correct' ? styles.feedbackCorrect : styles.feedbackIncorrect}>
            {feedbackState === 'correct' ? '✓ CORRECT' : '✗ INCORRECT'}
          </div>
        )}
        <div className={styles.options}>
          {question.options.map((opt, i) => {
            const isSelected = answers[currentIdx] === i;
            const styleOverride = feedbackState !== 'idle' && isSelected ? {
              borderColor: feedbackState === 'correct' ? 'var(--neon-green)' : '#ff4040',
              marginLeft: '10px'
            } : {};

            return (
              <NeonButton
                key={i}
                variant="outline"
                onClick={() => handleSelect(i)}
                className={styles.optionBtn}
                disabled={feedbackState !== 'idle'}
                style={styleOverride as React.CSSProperties}
              >
                <span className={styles.optionLetter}>{['A', 'B', 'C', 'D'][i]}.</span>
                {opt.text}
              </NeonButton>
            );
          })}
        </div>

        {feedbackState !== 'idle' && explanation && (
          <div className={styles.explanationBox}>
            <span className={styles.explanationTitle}>ANALYSIS</span>
            {explanation}
          </div>
        )}

        {feedbackState !== 'idle' && (
          <div className={styles.actionRow}>
            <NeonButton variant="cyan" onClick={handleNext}>
              {currentIdx + 1 < assessmentQuestions.length ? 'NEXT QUESTION >' : 'COMPLETE ASSESSMENT'}
            </NeonButton>
          </div>
        )}
      </div>
    </HudFrame>
  );
}
