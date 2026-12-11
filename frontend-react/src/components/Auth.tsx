import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useForm, useStore } from '@tanstack/react-form';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { HudFrame, NeonButton, TerminalText } from './ui';
import BinaryRain from './ui/BinaryRain';
import { IconShield } from './ui/icons';
import styles from './Auth.module.css';

export default function Auth(): JSX.Element {
  const [isLogin, setIsLogin] = useState(true);
  const { login, register } = useAuth();
  const form = useForm({
    defaultValues: {
      username: '',
      email: '',
      password: '',
    },
    onSubmit: async ({ value }) => {
      try {
        if (isLogin) {
          await login(value.username, value.password);
          toast.success('Welcome back, operative.');
          return;
        }

        if (!value.email) {
          toast.error('Email is required');
          return;
        }
        if (value.password.length < 8) {
          toast.error('Password must be at least 8 characters');
          return;
        }
        await register(value.username, value.email, value.password);
        toast.success('Account created! Welcome to Cyber_Hunter.');
      } catch (err: unknown) {
        const e = err as { response?: { data?: { detail?: unknown } }; message?: string };
        const errorMessage = e.response?.data?.detail ?? e.message ?? 'Authentication failed';
        if (typeof errorMessage === 'string') {
          toast.error(errorMessage);
        } else if (Array.isArray(errorMessage)) {
          toast.error((errorMessage as Array<{ msg?: string; message?: string }>).map(err => err.msg || err.message).join(', ') || 'Validation failed');
        } else {
          toast.error('Authentication failed. Check your credentials.');
        }
      }
    },
  });
  const loading = useStore(form.store, (state) => state.isSubmitting);
  const values = useStore(form.store, (state) => state.values);
  const password = useStore(form.store, (state) => state.values.password);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    if (loading) return;
    await form.handleSubmit();
  };

  return (
    <div className={styles.authPage}>
      <BinaryRain
        density={0.8}
        speed={1.2}
        opacity={0.85}
        color="cyan"
      />
      <motion.div
        className={styles.authCard}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className={styles.authHeader}>
          <div className={styles.authLogo}>
            <IconShield size={48} />
          </div>
          <h1 className={`${styles.authTitle} glitch-text`} data-text="CYBER_HUNTER">CYBER_HUNTER</h1>
          <p className={styles.authSubtitle}>
            <TerminalText text="Secure authentication required..." speed={25} />
          </p>
        </div>

        <HudFrame>
          <div className={styles.authTabs}>
            <button
              className={`${styles.tabBtn} ${isLogin ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setIsLogin(true);
                form.reset();
              }}
            >
              LOGIN
            </button>
            <button
              className={`${styles.tabBtn} ${!isLogin ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setIsLogin(false);
                form.reset();
              }}
            >
              REGISTER
            </button>
          </div>

          <form onSubmit={handleSubmit} className={styles.authForm}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>USERNAME</label>
              <input
                className={styles.formInput}
                type="text"
                value={values.username}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => form.setFieldValue('username', e.target.value)}
                required
                placeholder="Enter your handle"
              />
            </div>

            <AnimatePresence>
              {!isLogin && (
                <motion.div
                  className={styles.formGroup}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <label className={styles.formLabel}>EMAIL</label>
                  <input
                    className={styles.formInput}
                    type="email"
                    value={values.email}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => form.setFieldValue('email', e.target.value)}
                    required
                    placeholder="Enter your email"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div className={styles.formGroup}>
              <label className={styles.formLabel}>PASSWORD</label>
              <input
                className={styles.formInput}
                type="password"
                value={values.password}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => form.setFieldValue('password', e.target.value)}
                required
                minLength={8}
                placeholder="Min 8 characters"
              />
              {!isLogin && password && (
                <div className={styles.pwRequirements}>
                  <span className={password.length >= 8 ? styles.pwReqMet : styles.pwReqUnmet}>
                    {password.length >= 8 ? '✓' : '○'} At least 8 characters
                  </span>
                </div>
              )}
            </div>

            <NeonButton
              type="submit"
              variant="cyan"
              size="lg"
              className={styles.submitBtn}
              disabled={loading}
            >
              {loading ? 'AUTHENTICATING...' : isLogin ? '▶ LOGIN' : '▶ REGISTER'}
            </NeonButton>
          </form>

          <div className={styles.authFooter}>
            {isLogin ? "No account? " : 'Already registered? '}
            <button type="button" className={styles.switchLink} onClick={() => {
              setIsLogin(!isLogin);
              form.reset();
            }}>
              {isLogin ? 'Register' : 'Login'}
            </button>
          </div>
        </HudFrame>
      </motion.div>
    </div>
  );
}
