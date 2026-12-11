import React from 'react';
import styles from './PauseMenu.module.css';

interface PauseMenuProps {
    isOpen: boolean;
    health: number;
    firewall: number;
    bandwidth: number;
    dataCollected: number;
    equippedTool: string;
    inventoryItems: string[];
    onClose: () => void;
    onEquipTool: (tool: string) => void;
}

const AVAILABLE_TOOLS = ['Pulse Exploit', 'Ghost Proxy', 'Firewall Spike', 'Sentinel Jammer'];

export default function PauseMenu({
    isOpen,
    health,
    firewall,
    bandwidth,
    dataCollected,
    equippedTool,
    inventoryItems,
    onClose,
    onEquipTool,
}: PauseMenuProps): JSX.Element | null {
    if (!isOpen) return null;

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Operation pause menu">
            <div className={styles.backdrop} onClick={onClose} />
            <section className={styles.panel}>
                <header className={styles.header}>
                    <h2 className={styles.title}>OPERATION PAUSED</h2>
                    <button className={styles.closeButton} onClick={onClose}>RESUME</button>
                </header>

                <div className={styles.grid}>
                    <div className={styles.card}>
                        <h3 className={styles.cardTitle}>Agent Status</h3>
                        <div className={styles.statRow}><span>Health</span><strong>{Math.ceil(health)}%</strong></div>
                        <div className={styles.statRow}><span>Firewall</span><strong>{Math.ceil(firewall)}%</strong></div>
                        <div className={styles.statRow}><span>Bandwidth</span><strong>{Math.ceil(bandwidth)}%</strong></div>
                        <div className={styles.statRow}><span>Data</span><strong>{dataCollected} GB</strong></div>
                    </div>

                    <div className={styles.card}>
                        <h3 className={styles.cardTitle}>Loadout</h3>
                        <p className={styles.subtleText}>Equipped Tool: <span className={styles.toolText}>{equippedTool}</span></p>
                        <div className={styles.toolList}>
                            {AVAILABLE_TOOLS.map((tool) => (
                                <button
                                    key={tool}
                                    className={`${styles.toolButton} ${equippedTool === tool ? styles.toolButtonActive : ''}`}
                                    onClick={() => onEquipTool(tool)}
                                >
                                    {tool}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={styles.card}>
                        <h3 className={styles.cardTitle}>Inventory</h3>
                        {inventoryItems.length === 0 ? (
                            <p className={styles.subtleText}>No recovered items yet.</p>
                        ) : (
                            <ul className={styles.itemList}>
                                {inventoryItems.slice(0, 8).map((item) => (
                                    <li key={item} className={styles.item}>{item}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <footer className={styles.footer}>[P] Resume • [ESC] Close</footer>
            </section>
        </div>
    );
}
