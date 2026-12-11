import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import api from '../api';
import { queryKeys } from '../queryKeys';
import styles from './Leaderboard.module.css';

interface LeaderboardEntry {
    rank: number;
    user_id: string;
    username: string;
    display_name: string;
    level: number;
    xp: number;
    character_class: string;
    is_current_user: boolean;
}


// Tiered rank titles and icons
const TIER_ICON = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    if (rank <= 10) return '★';
    if (rank <= 25) return '▲';
    if (rank <= 50) return '◆';
    return `#${rank}`;
};

const TIER_TITLE = (rank: number) => {
    if (rank === 1) return 'CYBER LEGEND';
    if (rank === 2) return 'ELITE SENTINEL';
    if (rank === 3) return 'MASTER OPERATIVE';
    if (rank <= 10) return 'VANGUARD';
    if (rank <= 25) return 'ENFORCER';
    if (rank <= 50) return 'AGENT';
    return 'RECRUIT';
};

const Leaderboard: React.FC = () => {
    const { user } = useAuth();

    const { data: rawEntries, isLoading: loading, error: queryError } = useQuery({
        queryKey: queryKeys.leaderboard(),
        // Re-fetch when the current user changes (login/logout)
        queryFn: () => api.get<LeaderboardEntry[]>('/api/leaderboard/'),
        enabled: !!user,
    });

    const entries: LeaderboardEntry[] = Array.isArray(rawEntries)
        ? rawEntries
        : ((rawEntries as { data?: LeaderboardEntry[] } | undefined)?.data ?? []);

    if (loading) {
        return (
            <div className={styles.loadingWrap}>
                <span className={styles.loadingDot} />
                <span className={styles.loadingDot} />
                <span className={styles.loadingDot} />
            </div>
        );
    }

    if (queryError) {
        return <p className={styles.error}>Failed to load leaderboard.</p>;
    }

    return (
        <div className={styles.wrapper}>
            <div className={styles.header}>
                <span className={styles.headerIcon}>◈</span>
                <h3 className={styles.title}>OPERATIVE RANKINGS</h3>
            </div>

            <div className={styles.list}>
                {entries.map((entry, i) => (
                    <motion.div
                        key={entry.user_id}
                        className={`${styles.row} ${entry.is_current_user ? styles.currentUser : ''} ${i < 3 ? styles.topThree : ''}`}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.04, duration: 0.25 }}
                    >

                        <div className={styles.rankIconCol}>
                            <span className={styles.rank}>{TIER_ICON(entry.rank)}</span>
                        </div>
                        <div className={styles.info}>
                            <span className={styles.name}>
                                {entry.display_name}
                                {entry.is_current_user && <span className={styles.youBadge}> YOU</span>}
                            </span>
                            <div>
                                <span className={styles.class}>{entry.character_class}</span>
                                <span className={styles.tierTitle} style={{ marginLeft: '6px' }}>{TIER_TITLE(entry.rank)}</span>
                            </div>
                        </div>

                        <div className={`${styles.stats} ${styles.xpCol}`}>
                            <span className={styles.level}>LVL {entry.level}</span>
                            <span className={styles.xp}>{entry.xp.toLocaleString()} XP</span>
                        </div>
                    </motion.div>
                ))}

                {entries.length === 0 && (
                    <p className={styles.empty}>No operatives registered yet.</p>
                )}
            </div>
        </div>
    );
};

export default Leaderboard;
