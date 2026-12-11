import React, { useMemo } from 'react';
import styles from './TopicRadar.module.css';

const TOPIC_COLOURS: Record<string, string> = {
  phishing: 'var(--neon-cyan)',
  passwords: 'var(--neon-magenta)',
  social_engineering: 'var(--neon-yellow)',
  privacy: 'var(--neon-green)',
  network_security: 'var(--neon-orange)',
  remember: 'var(--neon-green)',
  understand: 'var(--neon-cyan)',
  apply: 'var(--neon-yellow)',
  analyze: 'var(--neon-magenta)',
  evaluate: 'var(--neon-orange)',
  create: 'var(--neon-red)',
};

interface RadarDataItem {
  topic: string;
  label: string;
  value: number;
}

interface BloomMastery {
  remember?: number;
  understand?: number;
  apply?: number;
  analyze?: number;
  evaluate?: number;
  create?: number;
}

interface TopicRadarProps {
  data?: RadarDataItem[];
  bloom_mastery?: BloomMastery;
  size?: number;
}

export default function TopicRadar({
  data,
  bloom_mastery,
  size = 200,
}: TopicRadarProps): React.ReactElement | null {
  const chartData = useMemo(() => {
    const raw = (bloom_mastery ? [
        { topic: 'remember', label: 'REMEMBER', value: (bloom_mastery.remember ?? 0) },
        { topic: 'understand', label: 'UNDERSTAND', value: (bloom_mastery.understand ?? 0) },
        { topic: 'apply', label: 'APPLY', value: (bloom_mastery.apply ?? 0) },
        { topic: 'analyze', label: 'ANALYZE', value: (bloom_mastery.analyze ?? 0) },
        { topic: 'evaluate', label: 'EVALUATE', value: (bloom_mastery.evaluate ?? 0) },
        { topic: 'create', label: 'CREATE', value: (bloom_mastery.create ?? 0) },
      ] : (data && data.length > 0 ? data : [
      { topic: 'remember', label: 'REMEMBER', value: 0 },
      { topic: 'understand', label: 'UNDERSTAND', value: 0 },
      { topic: 'apply', label: 'APPLY', value: 0 },
      { topic: 'analyze', label: 'ANALYZE', value: 0 },
      { topic: 'evaluate', label: 'EVALUATE', value: 0 },
      { topic: 'create', label: 'CREATE', value: 0 },
    ]));
    
    // Fallback if all values are 0
    const allZero = raw.every(d => d.value === 0);
    if (allZero) {
        return (bloom_mastery ? [
          { topic: 'remember', label: 'REMEMBER', value: 1 },
          { topic: 'understand', label: 'UNDERSTAND', value: 1 },
          { topic: 'apply', label: 'APPLY', value: 1 },
          { topic: 'analyze', label: 'ANALYZE', value: 1 },
          { topic: 'evaluate', label: 'EVALUATE', value: 1 },
          { topic: 'create', label: 'CREATE', value: 1 },
        ] : [
          { topic: 'phishing', label: 'Phishing', value: 1 },
          { topic: 'passwords', label: 'Passwords', value: 1 },
          { topic: 'social_engineering', label: 'Social Eng.', value: 1 },
          { topic: 'privacy', label: 'Privacy', value: 1 },
          { topic: 'network_security', label: 'Network', value: 1 },
        ]);
    }
    return raw;
  }, [data, bloom_mastery]);

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2 - 45;
  const sides = chartData.length || 5;
  const angleStep = (2 * Math.PI) / sides;
  const startAngle = -Math.PI / 2;

  const getPoint = (index: number, value: number): [number, number] => {
    const angle = startAngle + index * angleStep;
    const r = (value / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const makePoly = (value: number) =>
    Array.from({ length: sides }, (_, i) => getPoint(i, value).join(',')).join(' ');

  const gridLevels = [33, 66, 100];
  const dataPoints = chartData.map((d, i) => getPoint(i, d.value));
  const dataPoly = dataPoints.map((p) => p.join(',')).join(' ');

  const labelPoints = chartData.map((d, i) => {
    const angle = startAngle + i * angleStep;
    const r = maxR + 18;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as [number, number];
  });

  if (sides === 0) return null;

  return (
    <div className={styles.wrapper} role="img" aria-label="Mastery radar chart">
      <svg className={styles.svg} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {gridLevels.map((level) => (
          <polygon key={level} className={styles.gridLine} points={makePoly(level)} />
        ))}
        {Array.from({ length: sides }, (_, i) => {
          const [x, y] = getPoint(i, 100);
          return (
            <line
              key={`axis-${i}`}
              className={styles.axisLine}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
            />
          );
        })}
        <polygon className={styles.dataArea} points={dataPoly} />
        {dataPoints.map(([x, y], i) => (
          <circle key={`dp-${i}`} className={styles.dataPoint} cx={x} cy={y} r={3} />
        ))}
        {labelPoints.map(([x, y], i) => {
          const item = chartData[i] ?? { topic: '', label: '' };
          const topicKey = item.topic ?? '';
          let displayLabel = item.label ?? topicKey.replace(/_/g, ' ');
          // Truncate label if too long (max 14 chars)
          const maxLen = 14;
          let truncated = false;
          if (displayLabel.length > maxLen) {
            displayLabel = displayLabel.slice(0, maxLen - 1) + '…';
            truncated = true;
          }
          return (
            <text
              key={`lbl-${i}`}
              className={styles.label}
              x={x}
              y={y}
              style={{ fill: TOPIC_COLOURS[topicKey] ?? 'var(--text-secondary)' }}
            >
              {truncated ? <title>{item.label}</title> : null}
              {displayLabel}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
