import React from 'react';
import styles from './TickerWrap.module.css';

const TICKER_MESSAGES = [
  'To play a scenario, head to Open World.',
  'To customise your avatar, visit the Avatar tab.',
  'Analytics and progress insights are in Analytics.',
  'Sentinel upgrades and tiers are in Sentinel.',
  'Check the Leaderboard to compare your progress!'
];

export default function TickerWrap() {
  const [index, setIndex] = React.useState(0);
  React.useEffect(() => {
    const interval = setInterval(() => {
      setIndex((i) => (i + 1) % TICKER_MESSAGES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);
  return (
    <div className={styles.tickerWrap}>
      <span className={styles.tickerIcon}>ℹ️</span>
      <span className={styles.tickerText}>{TICKER_MESSAGES[index]}</span>
    </div>
  );
}
