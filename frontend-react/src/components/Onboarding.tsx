import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useStore } from '@tanstack/react-form';
import { HudFrame, NeonButton, TerminalText } from './ui';
import { useAuth } from '../contexts/AuthContext';
import { useGame } from '../contexts/GameContext';
import api from '../api';
import { queryKeys } from '../queryKeys';
import styles from './Onboarding.module.css';

const AVATAR_PRESETS = [
  { id: 'cyber_guardian', emoji: '🛡️', name: 'Cyber Guardian' },
  { id: 'code_warrior',  emoji: '⚔️', name: 'Code Warrior' },
  { id: 'security_ninja', emoji: '🥷', name: 'Security Ninja' },
  { id: 'tech_wizard',   emoji: '🧙', name: 'Tech Wizard' },
  { id: 'digital_detective', emoji: '🕵️', name: 'Digital Detective' },
  { id: 'firewall_phoenix', emoji: '🔥', name: 'Firewall Phoenix' },
];

const FAMILIARITY_OPTIONS = [
  { value: 'beginner',     emoji: '🔰', label: 'NEW RECRUIT',  desc: 'I\'m new to cybersecurity' },
  { value: 'intermediate', emoji: '⚡', label: 'FIELD AGENT',   desc: 'I know the basics' },
  { value: 'advanced',     emoji: '🛡️', label: 'VETERAN',       desc: 'I have hands-on experience' },
];

const ASSESSMENT_QUESTIONS = [
  {
    id: 'q1_phishing',
    topic: 'phishing',
    question: 'Which of the following is a common indicator of a phishing email?',
    options: [
      { id: 'a', text: 'A misspelled sender domain (e.g., @g00gle.com)', correct: true },
      { id: 'b', text: 'An email from a contact in your address book', correct: false },
      { id: 'c', text: 'A link using HTTPS', correct: false },
      { id: 'd', text: 'An email with no attachments', correct: false },
    ],
  },
  {
    id: 'q2_passwords',
    topic: 'passwords',
    question: 'What makes a password most resistant to cracking?',
    options: [
      { id: 'a', text: "Using your pet's name with a number", correct: false },
      { id: 'b', text: 'A long passphrase with mixed characters', correct: true },
      { id: 'c', text: 'Changing it every week', correct: false },
      { id: 'd', text: 'Writing it on a sticky note for reference', correct: false },
    ],
  },
  {
    id: 'q3_social_engineering',
    topic: 'social_engineering',
    question: 'A caller claims to be from IT support and asks for your password. What should you do?',
    options: [
      { id: 'a', text: 'Provide it — they need it to fix your issue', correct: false },
      { id: 'b', text: 'Give them a fake password', correct: false },
      { id: 'c', text: 'Refuse, verify their identity independently, and report it', correct: true },
      { id: 'd', text: 'Ask them to email you instead', correct: false },
    ],
  },
  {
    id: 'q4_privacy',
    topic: 'privacy',
    question: 'A website asks you to accept cookies. Which action best protects your privacy?',
    options: [
      { id: 'a', text: 'Always accept all cookies for the best browsing experience', correct: false },
      { id: 'b', text: 'Review the cookie settings and only accept essential cookies', correct: true },
      { id: 'c', text: "Ignore the banner — it doesn't matter", correct: false },
      { id: 'd', text: 'Delete your browser after each session', correct: false },
    ],
  },
  {
    id: 'q5_network_security',
    topic: 'network_security',
    question: "You need to connect to your company's systems from a coffee shop. What is the safest approach?",
    options: [
      { id: 'a', text: "Connect directly using the coffee shop's open Wi-Fi", correct: false },
      { id: 'b', text: 'Use your mobile phone as a hotspot or connect via a company VPN', correct: true },
      { id: 'c', text: "Ask the barista for the Wi-Fi password — a password means it's secure", correct: false },
      { id: 'd', text: 'Use the open Wi-Fi but avoid online banking — other activities are fine', correct: false },
    ],
  },
];

export default function Onboarding(): JSX.Element {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { markOnboardingComplete } = useGame();
  const queryClient = useQueryClient();
  const resolvedUserId = user?.user_id || user?.id || null;
  const onboardingForm = useForm({
    defaultValues: {
      familiarity: '',
      selectedAvatar: '',
      handle: '',
    },
    onSubmit: async () => {
      // Submit is handled by step-specific actions.
    },
  });
  const familiarity = useStore(onboardingForm.store, (state) => state.values.familiarity);
  const selectedAvatar = useStore(onboardingForm.store, (state) => state.values.selectedAvatar);
  const handle = useStore(onboardingForm.store, (state) => state.values.handle);
  const [step, setStep] = useState(0); // 0=familiarity, 1=assessment, 2=avatar
  const [questionIndex, setQuestionIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [assessmentResponses, setAssessmentResponses] = useState<Record<string, string>>({});
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [saving, setSaving] = useState(false);
  const updateProfileMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.put('/api/users/me', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['authUser'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.userMe(String(resolvedUserId ?? 'me')) });
    },
  });
  const updateAvatarMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.put('/api/avatars/me/appearance', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.avatar(String(resolvedUserId ?? 'me')) });
      queryClient.invalidateQueries({ queryKey: queryKeys.items(String(resolvedUserId ?? 'me')) });
    },
  });

  const handleFamiliaritySelect = (value: string): void => {
    onboardingForm.setFieldValue('familiarity', value);
  };

  const handleNextFromFamiliarity = (): void => {
    if (!familiarity) return;
    setStep(1);
  };

  const handleAnswerSelect = (option: { id: string; correct: boolean }): void => {
    if (answered) return;
    const questionId = ASSESSMENT_QUESTIONS[questionIndex]?.id;
    if (questionId) {
      setAssessmentResponses((prev) => ({
        ...prev,
        [questionId]: option.id,
      }));
    }
    setSelectedOption(option.id);
    setAnswered(true);
    if (option.correct) {
      setCorrectCount(prev => prev + 1);
    }
    // Auto-advance after brief feedback
    setTimeout(() => {
      if (questionIndex < ASSESSMENT_QUESTIONS.length - 1) {
        setQuestionIndex(prev => prev + 1);
        setSelectedOption(null);
        setAnswered(false);
      } else {
        setStep(2);
      }
    }, 800);
  };

  const handleComplete = async (): Promise<void> => {
    if (!familiarity) {
      return;
    }
    if (!selectedAvatar) {
      return;
    }

    const finalHandle = (handle || '').trim();
    if (!finalHandle) {
      return;
    }

    setSaving(true);
    try {
      const scorePercentage = (correctCount / ASSESSMENT_QUESTIONS.length) * 100;

      // Update user profile with onboarding data
      await updateProfileMutation.mutateAsync({
        onboarding_completed: true,
        familiarity_level: familiarity,
        assessment_score: scorePercentage,
        initial_assessment_score: scorePercentage, // For KPI infra (Step 8a)
        assessment_total_questions: ASSESSMENT_QUESTIONS.length,
        assessment_correct_answers: correctCount,
        assessment_answered_questions: Object.keys(assessmentResponses).length,
        assessment_responses: assessmentResponses,
        display_name: finalHandle,
        selected_avatar_preset: selectedAvatar,
      });

      markOnboardingComplete();
      await refreshUser();
      
      // Update avatar
      if (user) {
        try {
          await updateAvatarMutation.mutateAsync({
            name: finalHandle,
            preset: selectedAvatar,
          });
        } catch (avatarError) {
          console.error('Failed to update avatar during onboarding:', avatarError);
        }
      }
      navigate('/');
    } catch (error) {
      console.error('Failed to save onboarding:', error);
      // Navigate anyway
      navigate('/');
    } finally {
      setSaving(false);
    }
  };

  const currentQuestion = ASSESSMENT_QUESTIONS[questionIndex];

  return (
    <div className={`${styles.onboarding} route-content-container route-content-fill`}>
      <div className={styles.wrapper}>
        {/* Step indicator */}
        <div className={styles.stepIndicator}>
          {[0, 1, 2].map((s, i) => (
            <React.Fragment key={s}>
              {i > 0 && (
                <div className={`${styles.stepLine} ${step >= s ? styles.stepLineActive : ''}`} />
              )}
              <div
                className={`${styles.stepDot} ${
                  step === s ? styles.stepDotActive : step > s ? styles.stepDotCompleted : ''
                }`}
              />
            </React.Fragment>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* Step 0: Familiarity */}
          {step === 0 && (
            <motion.div
              key="familiarity"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.3 }}
            >
              <HudFrame title="OPERATIVE ASSESSMENT">
                <div className={styles.terminalLine}>
                  <TerminalText
                    text="Scanning operative profile... Identity confirmed."
                    speed={25}
                  />
                </div>
                <div className={styles.stepHeader}>
                  How familiar are you with cybersecurity?
                </div>
                <div className={styles.familiarityGrid}>
                  {FAMILIARITY_OPTIONS.map((opt) => (
                    <div
                      key={opt.value}
                      className={`${styles.familiarityCard} ${
                        familiarity === opt.value ? styles.familiarityCardSelected : ''
                      }`}
                      onClick={() => handleFamiliaritySelect(opt.value)}
                    >
                      <span className={styles.familiarityEmoji}>{opt.emoji}</span>
                      <div>
                        <div className={styles.familiarityLabel}>{opt.label}</div>
                        <div className={styles.familiarityDesc}>{opt.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className={styles.actions}>
                  <NeonButton
                    variant="cyan"
                    onClick={handleNextFromFamiliarity}
                    disabled={!familiarity}
                  >
                    NEXT →
                  </NeonButton>
                </div>
              </HudFrame>
            </motion.div>
          )}

          {/* Step 1: Assessment */}
          {step === 1 && (
            <motion.div
              key="assessment"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.3 }}
            >
              <HudFrame title="THREAT ASSESSMENT">
                <div className={styles.questionNumber}>
                  Question {questionIndex + 1} / {ASSESSMENT_QUESTIONS.length}
                </div>
                <div className={styles.questionText}>
                  {currentQuestion.question}
                </div>
                <div className={styles.optionsGrid}>
                  {currentQuestion.options.map((option) => {
                    let optionClass = styles.optionButton;
                    if (answered && selectedOption === option.id) {
                      optionClass += ` ${option.correct ? styles.optionCorrect : styles.optionIncorrect}`;
                    } else if (answered && option.correct) {
                      optionClass += ` ${styles.optionCorrect}`;
                    }
                    return (
                      <button
                        key={option.id}
                        className={optionClass}
                        onClick={() => handleAnswerSelect(option)}
                        disabled={answered}
                      >
                        {option.id.toUpperCase()}) {option.text}
                      </button>
                    );
                  })}
                </div>
                <div className={styles.scoreDisplay}>
                  Score: {correctCount}/{questionIndex + (answered ? 1 : 0)}
                </div>
              </HudFrame>
            </motion.div>
          )}

          {/* Step 2: Avatar */}
          {step === 2 && (
            <motion.div
              key="avatar"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.3 }}
            >
              <HudFrame title="SELECT YOUR OPERATIVE">
                <div className={styles.avatarGrid}>
                  {AVATAR_PRESETS.map((preset) => (
                    <div
                      key={preset.id}
                      className={`${styles.avatarOption} ${
                        selectedAvatar === preset.id ? styles.avatarOptionSelected : ''
                      }`}
                      onClick={() => onboardingForm.setFieldValue('selectedAvatar', preset.id)}
                    >
                      <span className={styles.avatarEmoji}>{preset.emoji}</span>
                      <span className={styles.avatarName}>{preset.name}</span>
                    </div>
                  ))}
                </div>
                <div className={styles.handleGroup}>
                  <label className={styles.handleLabel}>OPERATIVE HANDLE:</label>
                  <input
                    className={styles.handleInput}
                    type="text"
                    value={handle}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => onboardingForm.setFieldValue('handle', e.target.value.slice(0, 20))}
                    placeholder="Enter your handle..."
                    maxLength={20}
                  />
                </div>
                <div className={styles.actions}>
                  <NeonButton
                    variant="cyan"
                    size="lg"
                    onClick={handleComplete}
                    disabled={saving || !selectedAvatar || !(handle || '').trim()}
                  >
                    {saving ? 'INITIALISING...' : '▶ BEGIN MISSION'}
                  </NeonButton>
                </div>
              </HudFrame>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
