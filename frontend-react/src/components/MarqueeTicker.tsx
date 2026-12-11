import React from 'react';
import styles from './MarqueeTicker.module.css';

const TICKER_ITEMS = [
  'SENTINEL ONLINE',
  'SECURE CHANNEL ACTIVE',
  'ENCRYPTION: AES-256',
  'THREAT INTEL: STREAMING',
  'TO PLAY A SCENARIO: OPEN WORLD',
  'CUSTOMISE AVATAR: AVATAR TAB',
  'ANALYTICS: ANALYTICS TAB',
  'LEADERBOARD: COMPARE PROGRESS',
];

export default function MarqueeTicker() {
  // Repeat items to ensure seamless loop
  const items = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className={styles.tickerWrap}>
      <div className={styles.ticker} role="marquee" aria-label="Data feed">
        <div className={styles.track} style={{ ['--ticker-speed' as any]: '40s' }}>
          {items.map((item, i) => [
            <span className={styles.item} key={`item-${i}`}>{item}</span>,
            <span className={styles.separator} key={`sep-${i}`}> ◆ </span>
          ])}
        </div>
      </div>
    </div>
  );
}
