import React from 'react';
import './NarrativeHooks.css';

const lore: { chapter: string; text: string }[] = [
  {
    chapter: 'Prologue',
    text: 'In the neon-lit city of Cyberscape, you awaken as a new recruit in the Sentinel Guild. Your journey begins with a mysterious message from your AI companion.',
  },
  {
    chapter: 'Mission 1',
    text: 'A wave of phishing attacks sweeps the city. Your first task: investigate the digital clues and protect the citizens.',
  },
  {
    chapter: 'Mission 2',
    text: "Encrypted secrets and password vaults are under threat. Unravel the mystery and secure the city's digital gates.",
  },
  {
    chapter: 'Mission 3',
    text: 'Social engineers lurk in the shadows. Use your skills and AI guidance to expose their schemes.',
  },
  {
    chapter: 'Epilogue',
    text: "With your AI companion by your side, you rise as a legendary cyber defender. The city's fate is shaped by your choices.",
  },
];

export default function NarrativeHooks(): JSX.Element {
  return (
    <div className="narrative-hooks">
      <h2>World Lore & Narrative Hooks</h2>
      <div className="lore-list">
        {lore.map((entry, idx) => (
          <div key={idx} className="lore-card">
            <h3>{entry.chapter}</h3>
            <p>{entry.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
