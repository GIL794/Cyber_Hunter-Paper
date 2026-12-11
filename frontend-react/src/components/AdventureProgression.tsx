import React, { useState } from 'react';
import './AdventureProgression.css';

const skillTree = [
  { id: 'xp', label: 'XP', unlocked: true },
  { id: 'phishing', label: 'Phishing Awareness', unlocked: false },
  { id: 'password', label: 'Password Security', unlocked: false },
  { id: 'social', label: 'Social Engineering Defence', unlocked: false },
  { id: 'privacy', label: 'Privacy & Data Protection', unlocked: false },
  { id: 'network', label: 'Network Security Fundamentals', unlocked: false },
];

interface AdventureProgressionProps {
  userXP?: number;
  unlockedSkills?: string[];
}

export default function AdventureProgression({
  userXP = 0,
  unlockedSkills = [],
}: AdventureProgressionProps): JSX.Element {
  const [selectedSkill, setSelectedSkill] = useState('xp');

  return (
    <div className="adventure-progression">
      <h2>RPG Progression & Skill Tree</h2>
      <div className="skill-tree">
        {skillTree.map((skill) => (
          <button
            key={skill.id}
            type="button"
            className={`skill-btn ${unlockedSkills.includes(skill.id) ? 'unlocked' : 'locked'} ${selectedSkill === skill.id ? 'selected' : ''}`}
            onClick={() => setSelectedSkill(skill.id)}
            disabled={!unlockedSkills.includes(skill.id)}
          >
            {skill.label}
          </button>
        ))}
      </div>
      <div className="skill-details">
        <h3>{skillTree.find((s) => s.id === selectedSkill)?.label}</h3>
        <p>Details and missions for this skill will appear here.</p>
      </div>
      <div className="xp-bar">
        <span>XP: {userXP}</span>
        <div className="xp-track">
          <div className="xp-fill" style={{ width: `${Math.min((userXP / 1000) * 100, 100)}%` }} />
        </div>
      </div>
    </div>
  );
}
