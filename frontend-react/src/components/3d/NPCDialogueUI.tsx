/**
 * NPCDialogueUI: HUD overlay for NPC conversations
 * Displays dialogue text, player choices, and manages dialogue flow
 */

import React, { useState, useCallback, useEffect } from 'react';
import styles from './NPCDialogueUI.module.css';
import {
  DialogueNode,
  DialogueChoice,
  NPCCharacterData,
  NPCConsequence,
} from './npcSystem';

interface NPCDialogueUIProps {
  isOpen: boolean;
  npc: NPCCharacterData | null;
  currentNode: DialogueNode | null;
  dialogueTree: DialogueNode[];
  onClose: () => void;
  onNodeChange?: (node: DialogueNode | null) => void;
  onChoiceSelected?: (choice: DialogueChoice, consequence?: NPCConsequence) => void;
  onDialogueEnd?: () => void;
}

export const NPCDialogueUI: React.FC<NPCDialogueUIProps> = ({
  isOpen,
  npc,
  currentNode,
  dialogueTree,
  onClose,
  onNodeChange,
  onChoiceSelected,
  onDialogueEnd,
}) => {
  const [displayedText, setDisplayedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [canContinue, setCanContinue] = useState(false);
  const textTimeoutRef = React.useRef<NodeJS.Timeout>();

  // Type out dialogue text character by character
  useEffect(() => {
    if (!currentNode) return;

    setDisplayedText('');
    setIsTyping(true);
    setCanContinue(false);

    const fullText = currentNode.text;
    let charIndex = 0;
    const typingSpeed = 30; // ms per character

    const typeChar = () => {
      if (charIndex < fullText.length) {
        setDisplayedText(fullText.slice(0, charIndex + 1));
        charIndex++;
        textTimeoutRef.current = setTimeout(typeChar, typingSpeed);
      } else {
        setIsTyping(false);
        setCanContinue(true);
      }
    };

    typeChar();

    return () => {
      if (textTimeoutRef.current) clearTimeout(textTimeoutRef.current);
    };
  }, [currentNode]);

  // Handle choice selection
  const handleChoiceClick = useCallback(
    (choice: DialogueChoice) => {
      if (!currentNode) return;

      onChoiceSelected?.(choice, choice.consequence);

      // Find next node
      const nextNode = choice.nextNodeId
        ? dialogueTree.find((n) => n.id === choice.nextNodeId)
        : null;

      if (nextNode) {
        onNodeChange?.(nextNode);
      } else {
        // Dialogue ended
        onDialogueEnd?.();
        onClose();
      }
    },
    [currentNode, dialogueTree, onNodeChange, onChoiceSelected, onDialogueEnd, onClose]
  );

  // Handle auto-continue
  const handleContinue = useCallback(() => {
    if (!currentNode) return;

    if (currentNode.choices && currentNode.choices.length > 0) {
      // Show choices - handled by render
      return;
    }

    if (currentNode.nextNodeId) {
      const nextNode = dialogueTree.find((n) => n.id === currentNode.nextNodeId);
      if (nextNode) {
        onNodeChange?.(nextNode);
      }
    } else {
      // Dialogue complete
      onDialogueEnd?.();
      onClose();
    }
  }, [currentNode, dialogueTree, onNodeChange, onDialogueEnd, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }

      if (event.code === 'Space' && canContinue && (!currentNode?.choices || currentNode.choices.length === 0)) {
        event.preventDefault();
        handleContinue();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, canContinue, currentNode, handleContinue, onClose]);

  if (!isOpen || !currentNode || !npc) {
    return null;
  }

  return (
    <div className={styles.dialogueContainer}>
      {/* Backdrop blur */}
      <div className={styles.backdrop} onClick={onClose} />

      {/* Dialogue panel */}
      <div className={styles.panel}>
        {/* Speaker header */}
        <div className={styles.header}>
          <span className={styles.speakerIcon}>{npc.icon}</span>
          <h3 className={styles.speakerName}>{npc.name}</h3>
          <span className={styles.faction}>{npc.faction || 'Independent'}</span>
        </div>

        {/* Dialogue text area */}
        <div className={styles.textArea}>
          <p className={styles.dialogueText}>
            {currentNode.speaker === 'npc' ? `${npc.name}: ` : 'Player: '}
          </p>
          <p className={styles.dialogueContent}>{displayedText}</p>
          {isTyping && <span className={styles.cursor}>▋</span>}
        </div>

        {/* Choices or continue button */}
        {currentNode.choices && currentNode.choices.length > 0 ? (
          <div className={styles.choicesContainer}>
            {currentNode.choices.map((choice) => (
              <button
                key={choice.id}
                className={styles.choiceButton}
                onClick={() => handleChoiceClick(choice)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        ) : (
          <button
            className={`${styles.continueButton} ${
              canContinue ? styles.active : styles.disabled
            }`}
            onClick={handleContinue}
            disabled={!canContinue}
          >
            {canContinue ? '[SPACE] Continue' : 'Skip ►'}
          </button>
        )}

        {/* Action hint */}
        {currentNode.action && (
          <div className={styles.actionHint}>
            <span>{currentNode.action.toUpperCase()}: </span>
            <span>
              {currentNode.action === 'greet' && 'Friendly interaction'}
              {currentNode.action === 'warn' && 'Warning issued'}
              {currentNode.action === 'demand' && 'Demands made'}
              {currentNode.action === 'offer_quest' && 'Quest offered'}
              {currentNode.action === 'gossip' && 'Information shared'}
              {currentNode.action === 'flee' && 'NPC fleeing'}
            </span>
          </div>
        )}

        {/* Close hint */}
        <div className={styles.closeHint}>[ESC] Close</div>
      </div>
    </div>
  );
};

export default NPCDialogueUI;
