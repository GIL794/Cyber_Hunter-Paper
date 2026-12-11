import type { OutcomeNarrative } from '../types';

export const outcomeNarratives: Record<string, OutcomeNarrative> = {
  ghost_protocol: {
    code: 'ghost_protocol',
    title: 'GHOST PROTOCOL',
    flavour: 'Flawless extraction. No trace left.',
  },
  compromised: {
    code: 'compromised',
    title: 'COMPROMISED',
    flavour: 'Partial success. Loose ends remain.',
  },
  burned: {
    code: 'burned',
    title: 'BURNED — REVIEW REQUIRED',
    flavour: 'Mission failed. Regroup and retry.',
  },
};
