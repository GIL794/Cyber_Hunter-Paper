import React, { useState, useEffect, useRef } from 'react';
import styles from './MissionMap.module.css';

/* ── Types ────────────────────────────────────────────── */

interface MissionNode {
    id: string;
    label: string;
    /** Grid position (0–1 normalised, mapped to SVG viewBox) */
    x: number;
    y: number;
    status: 'available' | 'completed' | 'progress' | 'locked';
    district?: string;
    icon?: string;
}

interface MissionEdge {
    from: string;
    to: string;
}

interface MissionMapProps {
    scenarios: Record<string, unknown>[];
    getStatus: (s: Record<string, unknown>) => string;
    onLaunch: (scenarioOrId: Record<string, unknown> | string) => void;
    interactive?: boolean;
}

/* ── Helpers ──────────────────────────────────────────── */

/** Default layout positions for known scenario districts */
const DISTRICT_POSITIONS: Record<string, { x: number; y: number }> = {
    downtown: { x: 0.5, y: 0.38 },
    industrial: { x: 0.22, y: 0.62 },
    financial: { x: 0.78, y: 0.28 },
    residential: { x: 0.35, y: 0.22 },
    harbour: { x: 0.72, y: 0.68 },
};

const STATUS_ICONS: Record<string, string> = {
    available: '◉',
    completed: '✓',
    progress: '▶',
    locked: '🔒',
};

function buildNodes(scenarios: Record<string, unknown>[], getStatus: (s: Record<string, unknown>) => string): MissionNode[] {
    const FIXED_POSITIONS = [
        { x: 0.18, y: 0.20 }, // Network Perimeter Guard (0)
        { x: 0.44, y: 0.14 }, // Social Engineering Defense (1)
        { x: 0.67, y: 0.18 }, // Data Privacy & Protection (2)
        { x: 0.10, y: 0.55 }, // Password Security Fundamentals (3)
        { x: 0.36, y: 0.50 }, // Phishing Email Investigation (4)
        { x: 0.62, y: 0.52 }, // Password Security Challenge (5)
        { x: 0.22, y: 0.80 }, // Social Engineering Simulation (6)
        { x: 0.52, y: 0.78 }, // Privacy & Data Protection (7)
        { x: 0.80, y: 0.75 }, // Network Security Fundamentals (8)
    ];

    /** Map scenario title keywords to fixed grid indices for stable layout */
    function getFixedIndexForTitle(title: string, index: number): number {
        const t = (title || '').toLowerCase();
        // Exact match preferred
        if (t === 'network perimeter guard' || t.includes('perimeter')) return 0;
        if (t.includes('social engineering defense')) return 1;
        if (t.includes('privacy & protection') || t.includes('data privacy')) return 2;
        if (t.includes('password security fundamentals') || t.includes('password security basics')) return 3;
        if (t.includes('phishing')) return 4;
        if (t.includes('password security challenge')) return 5;
        if (t.includes('social engineering simulation')) return 6;
        if (t.includes('privacy & data protection')) return 7;
        if (t.includes('network security fundamentals')) return 8;
        return index % FIXED_POSITIONS.length;
    }

    return scenarios.map((s, i) => {
        const id = String(s._id ?? s.scenario_id ?? `node_${i}`);
        const title = String(s.title ?? 'Unknown Mission');
        const posIndex = getFixedIndexForTitle(title, i);
        const pos = FIXED_POSITIONS[posIndex] || { x: 0.1 + (i * 0.15), y: 0.1 + (i * 0.1) };
        
        // Ensure 10% safety margin
        const safeX = Math.max(0.10, Math.min(pos.x, 0.90));
        const safeY = Math.max(0.10, Math.min(pos.y, 0.90));
        
        const status = getStatus(s) as MissionNode['status'];

        return {
            id,
            label: title,
            x: safeX,
            y: safeY,
            status: (['available', 'completed', 'progress', 'locked'].includes(status) ? status : 'available') as MissionNode['status'],
            district: String(s.district ?? 'downtown'),
            icon: STATUS_ICONS[status] ?? '◉',
        };
    });
}

function buildEdges(nodes: MissionNode[]): MissionEdge[] {
    const edges: MissionEdge[] = [];
    for (let i = 1; i < nodes.length; i++) {
        edges.push({ from: nodes[i - 1].id, to: nodes[i].id });
    }
    return edges;
}

/* ── Component ────────────────────────────────────────── */

export default function MissionMap({
    scenarios,
    getStatus,
    onLaunch,
    interactive = true,
}: MissionMapProps): JSX.Element {
    const nodes = buildNodes(scenarios, getStatus);
    const edges = buildEdges(nodes);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    // Keyboard navigation (WASD + arrows + Enter)
    useEffect(() => {
        if (!interactive) return;
        const el = containerRef.current;
        if (!el) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (nodes.length === 0) return;

            const current = nodes[selectedIdx];
            if (!current) return;

            let nextIdx = selectedIdx;

            switch (e.key) {
                case 'w':
                case 'W':
                case 'ArrowUp': {
                    // Find closest node above
                    let best = -1;
                    let bestDist = Infinity;
                    nodes.forEach((n, i) => {
                        if (i === selectedIdx) return;
                        if (n.y < current.y) {
                            const d = Math.hypot(n.x - current.x, n.y - current.y);
                            if (d < bestDist) { bestDist = d; best = i; }
                        }
                    });
                    if (best >= 0) nextIdx = best;
                    break;
                }
                case 's':
                case 'S':
                case 'ArrowDown': {
                    let best = -1;
                    let bestDist = Infinity;
                    nodes.forEach((n, i) => {
                        if (i === selectedIdx) return;
                        if (n.y > current.y) {
                            const d = Math.hypot(n.x - current.x, n.y - current.y);
                            if (d < bestDist) { bestDist = d; best = i; }
                        }
                    });
                    if (best >= 0) nextIdx = best;
                    break;
                }
                case 'a':
                case 'A':
                case 'ArrowLeft': {
                    let best = -1;
                    let bestDist = Infinity;
                    nodes.forEach((n, i) => {
                        if (i === selectedIdx) return;
                        if (n.x < current.x) {
                            const d = Math.hypot(n.x - current.x, n.y - current.y);
                            if (d < bestDist) { bestDist = d; best = i; }
                        }
                    });
                    if (best >= 0) nextIdx = best;
                    break;
                }
                case 'd':
                case 'D':
                case 'ArrowRight': {
                    let best = -1;
                    let bestDist = Infinity;
                    nodes.forEach((n, i) => {
                        if (i === selectedIdx) return;
                        if (n.x > current.x) {
                            const d = Math.hypot(n.x - current.x, n.y - current.y);
                            if (d < bestDist) { bestDist = d; best = i; }
                        }
                    });
                    if (best >= 0) nextIdx = best;
                    break;
                }
                case 'Enter':
                case ' ': {
                    e.preventDefault();
                    const node = nodes[selectedIdx];
                    if (node && node.status !== 'locked') {
                        onLaunch(node.id);
                    }
                    return;
                }
                default:
                    return;
            }

            if (nextIdx !== selectedIdx) {
                e.preventDefault();
                setSelectedIdx(nextIdx);
            }
        };

        // Focus the container so keyboard events fire
        el.setAttribute('tabindex', '0');
        el.focus();

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [interactive, nodes, selectedIdx, onLaunch]);

    // SVG viewBox dimensions
    const VW = 800;
    const VH = 450;
    const NODE_R = 18;

    return (
        <div
            className={`${styles.mapContainer} ${!interactive ? styles.mapPassive : ''}`}
            ref={containerRef}
            aria-label={interactive ? 'Interactive mission map' : 'Mission map preview'}
        >
            <div className={styles.gridOverlay} />
            <div className={styles.scanlines} />


            <svg className={styles.mapSvg} viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMid meet">
                {/* Defs for glow filters */}
                <defs>
                    <filter id="neonGlow" x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>

                {/* District background labels */}
                {Object.entries(DISTRICT_POSITIONS).map(([name, pos]) => (
                    <foreignObject
                        key={name}
                        x={pos.x * VW - 50}
                        y={pos.y * VH - 45}
                        width="100"
                        height="20"
                        style={{ pointerEvents: 'none' }}
                    >
                        <div className={styles.districtLabel}>
                            {name}
                        </div>
                    </foreignObject>
                ))}

                {/* Edges */}
                {edges.map((edge) => {
                    const from = nodes.find((n) => n.id === edge.from);
                    const to = nodes.find((n) => n.id === edge.to);
                    if (!from || !to) return null;
                    const isActive =
                        (from.status === 'available' || from.status === 'completed') &&
                        (to.status === 'available' || to.status === 'completed');
                    return (
                        <line
                            key={`${edge.from}-${edge.to}`}
                            x1={from.x * VW}
                            y1={from.y * VH}
                            x2={to.x * VW}
                            y2={to.y * VH}
                            className={isActive ? styles.edgeLineActive : styles.edgeLine}
                        />
                    );
                })}

                {/* Nodes */}
                {nodes.map((node, i) => {
                    const cx = node.x * VW;
                    const cy = node.y * VH;
                    const isSelected = interactive && i === selectedIdx;
                    return (
                        <g
                            key={node.id}
                            className={styles.nodeGroup}
                            onClick={() => {
                                if (!interactive) return;
                                setSelectedIdx(i);
                                if (node.status !== 'locked') onLaunch(node.id);
                            }}
                            role={interactive ? 'button' : 'presentation'}
                            tabIndex={interactive ? 0 : -1}
                            aria-label={`${node.label} — ${node.status}`}
                        >
                            {/* Pulsing glow for available/progress nodes */}
                            {(node.status === 'available' || node.status === 'progress') && (
                                <circle
                                    cx={cx}
                                    cy={cy}
                                    r={NODE_R + 10}
                                    className={styles.pulseGlow}
                                />
                            )}
                            {/* Selection ring */}
                            <circle
                                cx={cx}
                                cy={cy}
                                r={NODE_R + 5}
                                className={`${styles.selectedRing} ${isSelected ? styles.active : ''}`}
                                filter="url(#neonGlow)"
                            />

                            {/* Main circle */}
                            <circle
                                cx={cx}
                                cy={cy}
                                r={NODE_R}
                                className={`${styles.nodeCircle} ${styles[node.status]}`}
                            />

                            {/* Icon */}
                            <text x={cx} y={cy} className={styles.nodeIcon}>
                                {node.icon}
                            </text>

                            {/* Tooltip on hover/focus */}
                            <title>{`${node.label} — ${node.status === 'completed' ? 'COMPLETE' : node.status === 'progress' ? 'IN PROGRESS' : node.status === 'locked' ? 'LOCKED' : 'READY'}`}</title>

                            {/* Label & status shown for all nodes via foreignObject for flexbox */}
                            <foreignObject
                                x={cx - 55}
                                y={cy + NODE_R + 4}
                                width="110"
                                height="80"
                                style={{ pointerEvents: 'none', overflow: 'visible' }}
                            >
                                <div className={styles.nodeLabelWrapper}>
                                    <div className={node.status === 'locked' ? styles.nodeLabelLocked : styles.nodeLabel}>
                                        {node.status === 'locked' ? '[CLASSIFIED]' : node.label}
                                    </div>

                                    {node.status !== 'locked' && (
                                        <div className={`${styles.nodeStatus} ${node.status === 'available' ? styles.nodeStatusReady : ''}`}>
                                            {node.status === 'completed' ? 'COMPLETE' : node.status === 'progress' ? 'IN PROGRESS' : 'READY'}
                                        </div>
                                    )}
                                </div>
                            </foreignObject>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}
