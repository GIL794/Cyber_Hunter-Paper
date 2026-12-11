import React from 'react';
import './Achievements.css';

const achievements = [
  { id: 'mission_complete', label: 'Mission Complete', description: 'Finish your first mission', unlocked: true },
  { id: 'cyberpunk_explorer', label: 'Cyberpunk Explorer', description: 'Visit all mission locations', unlocked: false },
  { id: 'rpg_master', label: 'RPG Master', description: 'Unlock all skills in the skill tree', unlocked: false },
  { id: 'ai_bond', label: 'AI Bond', description: 'Level up your AI companion', unlocked: false },
  { id: 'avatar_customizer', label: 'Avatar Customizer', description: 'Equip 3 unique items', unlocked: false },
];

export default function Achievements(): JSX.Element {
  return (
    <div className="achievements">
      <h2>Achievements & Collectibles</h2>
      <div className="achievement-list">
        {achievements.map((a) => (
          <div key={a.id} className={`achievement-card ${a.unlocked ? 'unlocked' : 'locked'}`}>
            <h3>{a.label}</h3>
            <p>{a.description}</p>
            <span className="status">{a.unlocked ? 'Unlocked' : 'Locked'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
