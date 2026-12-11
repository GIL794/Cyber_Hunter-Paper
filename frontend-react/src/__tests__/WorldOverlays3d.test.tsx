import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import PauseMenu from '../components/3d/PauseMenu';
import NPCDialogueUI from '../components/3d/NPCDialogueUI';
import type { DialogueNode, NPCCharacterData } from '../components/3d/npcSystem';

const sampleNpc: NPCCharacterData = {
  id: 'npc-guard-1',
  role: 'guard',
  position: [0, 0, 0],
  name: 'Officer Stark',
  icon: '👮',
  hpMax: 80,
  hp: 80,
  speed: 0.8,
  detectionRange: 30,
  threatThreshold: 0.3,
  faction: 'security',
};

describe('PauseMenu', () => {
  test('returns null when closed', () => {
    const { container } = render(
      <PauseMenu
        isOpen={false}
        health={100}
        firewall={80}
        bandwidth={100}
        dataCollected={10}
        equippedTool="Pulse Exploit"
        inventoryItems={[]}
        onClose={vi.fn()}
        onEquipTool={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  test('renders stats, tool loadout, empty inventory, and handles interactions', () => {
    const onClose = vi.fn();
    const onEquipTool = vi.fn();

    render(
      <PauseMenu
        isOpen={true}
        health={72.4}
        firewall={55.1}
        bandwidth={88.9}
        dataCollected={24}
        equippedTool="Pulse Exploit"
        inventoryItems={[]}
        onClose={onClose}
        onEquipTool={onEquipTool}
      />
    );

    expect(screen.getByRole('dialog', { name: /operation pause menu/i })).toBeInTheDocument();
    expect(screen.getByText('73%')).toBeInTheDocument();
    expect(screen.getByText('56%')).toBeInTheDocument();
    expect(screen.getByText('89%')).toBeInTheDocument();
    expect(screen.getByText('24 GB')).toBeInTheDocument();
    expect(screen.getByText('No recovered items yet.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ghost Proxy' }));
    expect(onEquipTool).toHaveBeenCalledWith('Ghost Proxy');

    fireEvent.click(screen.getByRole('button', { name: 'RESUME' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('caps displayed inventory items at 8', () => {
    const items = Array.from({ length: 10 }, (_, i) => `Encrypted Shard ${i + 1}`);
    render(
      <PauseMenu
        isOpen={true}
        health={100}
        firewall={100}
        bandwidth={100}
        dataCollected={5}
        equippedTool="Sentinel Jammer"
        inventoryItems={items}
        onClose={vi.fn()}
        onEquipTool={vi.fn()}
      />
    );

    expect(screen.getByText('Encrypted Shard 1')).toBeInTheDocument();
    expect(screen.getByText('Encrypted Shard 8')).toBeInTheDocument();
    expect(screen.queryByText('Encrypted Shard 9')).not.toBeInTheDocument();
  });
});

describe('NPCDialogueUI', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('returns null when closed or missing npc/node', () => {
    const { container } = render(
      <NPCDialogueUI
        isOpen={false}
        npc={sampleNpc}
        currentNode={null}
        dialogueTree={[]}
        onClose={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  test('types out dialogue, selects choices with consequences, and transitions nodes', () => {
    const onClose = vi.fn();
    const onNodeChange = vi.fn();
    const onChoiceSelected = vi.fn();
    const onDialogueEnd = vi.fn();

    const tree: DialogueNode[] = [
      {
        id: 'n1',
        speaker: 'npc',
        text: 'Halt!',
        action: 'warn',
        choices: [
          { id: 'c1', label: 'Bribe', nextNodeId: 'n2', consequence: { changeReputation: 10 } },
          { id: 'c2', label: 'Leave' },
        ],
      },
      {
        id: 'n2',
        speaker: 'player',
        text: 'Deal.',
        action: 'greet',
      },
    ];

    render(
      <NPCDialogueUI
        isOpen={true}
        npc={sampleNpc}
        currentNode={tree[0]}
        dialogueTree={tree}
        onClose={onClose}
        onNodeChange={onNodeChange}
        onChoiceSelected={onChoiceSelected}
        onDialogueEnd={onDialogueEnd}
      />
    );

    expect(screen.getByText('Officer Stark')).toBeInTheDocument();
    expect(screen.getByText('Warning issued')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByText('Halt!')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bribe' }));
    expect(onChoiceSelected).toHaveBeenCalledWith(tree[0].choices![0], { changeReputation: 10 });
    expect(onNodeChange).toHaveBeenCalledWith(tree[1]);

    // Choice without nextNodeId ends dialogue and closes
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onDialogueEnd).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('supports continue button, Space shortcut, Escape close, and action labels', () => {
    const onClose = vi.fn();
    const onNodeChange = vi.fn();
    const onDialogueEnd = vi.fn();

    const node1: DialogueNode = {
      id: 'n1',
      speaker: 'player',
      text: 'Hi',
      nextNodeId: 'n2',
      action: 'offer_quest',
    };
    const node2: DialogueNode = {
      id: 'n2',
      speaker: 'npc',
      text: 'Bye',
      action: 'flee',
    };

    const { rerender } = render(
      <NPCDialogueUI
        isOpen={true}
        npc={{ ...sampleNpc, faction: undefined }}
        currentNode={node1}
        dialogueTree={[node1, node2]}
        onClose={onClose}
        onNodeChange={onNodeChange}
        onDialogueEnd={onDialogueEnd}
      />
    );

    expect(screen.getByText('Independent')).toBeInTheDocument();
    expect(screen.getByText('Quest offered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /skip/i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    const continueBtn = screen.getByRole('button', { name: /continue/i });
    expect(continueBtn).not.toBeDisabled();

    fireEvent.keyDown(window, { code: 'Space' });
    expect(onNodeChange).toHaveBeenCalledWith(node2);

    rerender(
      <NPCDialogueUI
        isOpen={true}
        npc={sampleNpc}
        currentNode={node2}
        dialogueTree={[node1, node2]}
        onClose={onClose}
        onNodeChange={onNodeChange}
        onDialogueEnd={onDialogueEnd}
      />
    );
    expect(screen.getByText('NPC fleeing')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onDialogueEnd).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
