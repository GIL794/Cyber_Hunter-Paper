import React, { memo } from 'react';
import styles from './DataTicker.module.css';

interface DataTickerProps {
  items: string[];
  speed?: number;
  separator?: string;
}

function DataTicker({
  items,
  speed = 40,
  separator = ' ◆ ',
}: DataTickerProps): React.ReactElement | null {
  if (!items || items.length === 0) return null;

  const renderItems = (list: string[]) =>
    list.map((item, i) => (
      <React.Fragment key={i}>
        <span className={styles.item}>{item}</span>
        <span className={styles.separator}>{separator}</span>
      </React.Fragment>
    ));

  return (
    <div className={styles.ticker} role="marquee" aria-label="Data feed">
      <div className={styles.track} style={{ ['--ticker-speed' as string]: `${speed}s` }}>
        {renderItems(items)}
        {renderItems(items)}
      </div>
    </div>
  );
}

export default memo(DataTicker);
