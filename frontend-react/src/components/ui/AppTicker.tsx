import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../api';
import { queryKeys } from '../../queryKeys';
import { normalizeTickerItems } from '../../utils/tickerUtils';
import DataTicker from './DataTicker';
import styles from './AppTicker.module.css';

const FALLBACK_ITEMS = [
  'SENTINEL ONLINE',
  'SECURE CHANNEL ACTIVE',
  'ENCRYPTION: AES-256',
  'THREAT INTEL: STREAMING',
];

export default function AppTicker(): JSX.Element | null {
  const { user } = useAuth();
  const userId = String(user?.user_id ?? user?.id ?? '');

  const { data: tickerItems = FALLBACK_ITEMS } = useQuery({
    queryKey: queryKeys.ticker(userId || 'me'),
    enabled: Boolean(user),
    queryFn: async () => {
      const response = await api.get<unknown>('/api/analytics/ticker');
      const items = normalizeTickerItems(response);
      return items.length > 0 ? items : FALLBACK_ITEMS;
    },
    staleTime: 30 * 1000,
    refetchInterval: 30 * 1000,
  });

  if (!user) return null;

  return (
    <div className={styles.appTicker}>
      <DataTicker items={tickerItems} speed={40} />
    </div>
  );
}